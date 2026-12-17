import React, { useCallback, useEffect, useRef, useState } from 'react'
import { View, Text, StyleSheet, ActivityIndicator, useTVEventHandler, Animated } from 'react-native'
import { Image } from 'expo-image'
import { useEvent } from 'expo'
import { useVideoPlayer, VideoView } from 'expo-video'
import {
    Play, Pause, RotateCcw, RotateCw, Gauge, Minimize2, Maximize2, Frown,
} from 'lucide-react-native'
import { useTheme, PRIMARY_COLOR_HEX, SECONDARY_COLOR, DANGER_COLOR } from '../context/ThemeContext'
import FocusableView from '../layouts/FocusableView'
import FocusRegion from '../focus/FocusRegion'
import { PLACEHOLDER_IMAGE_TV } from '../config/config'

/**
 * TV 端自绘控件的视频播放器。
 *
 * 与 VideoPlayer.tsx 的区别：不使用 expo-video 的原生全屏和原生控件
 * （原生控件在 TV 上焦点态几乎看不出来）。这里由一层自己的 View 充当"全屏节点"，
 * 控件全部用 FocusableView 画，焦点框和应用其它部分一致。
 *
 * 该组件不改动 VideoPlayer.tsx，可以独立替换使用。
 */
interface TvVideoPlayerProps {
    uri: string
    poster?: string
    /** 顶部标题，可选 */
    title?: string
    /** 受控全屏。true 时本组件渲染成覆盖整屏的浮层 */
    fullscreen?: boolean
    /** 请求切换全屏：点击视频区域、点全屏按钮时触发 */
    onFullscreenChange?: (full: boolean) => void
    /** 是否自动播放，默认 true */
    autoPlay?: boolean
    /** 挂载后跳到这个时间（秒）。用于全屏切换导致重新挂载时接续播放进度 */
    startTime?: number
    /** 播放进度回调，供外部记住位置 */
    onProgress?: (currentTime: number) => void
}

/** 快进/快退按钮的步长（秒） */
const SEEK_STEP = 10
/** 方向键 / 遥控器快进快退键调进度的步长（秒）。按钮已经覆盖 10 秒，这里给大一档 */
const BAR_SEEK_STEP = 20
/** 全屏下控件自动隐藏延时（毫秒） */
const AUTO_HIDE_MS = 3000
/** 淡入/淡出时长 */
const FADE_IN_MS = 160
const FADE_OUT_MS = 260
/** 倍速档位，按下倍速按钮循环切换 */
const RATES = [1, 1.25, 1.5, 2, 0.75, 0.5]

const formatTime = (sec?: number): string => {
    if (!sec || sec < 0 || !Number.isFinite(sec)) return '00:00'
    const total = Math.floor(sec)
    const h = Math.floor(total / 3600)
    const m = Math.floor((total % 3600) / 60)
    const s = total % 60
    const mm = String(m).padStart(2, '0')
    const ss = String(s).padStart(2, '0')
    return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

const TvVideoPlayer: React.FC<TvVideoPlayerProps> = ({
    uri,
    poster,
    title,
    fullscreen = false,
    onFullscreenChange,
    autoPlay = true,
    startTime = 0,
    onProgress,
}) => {
    const { theme } = useTheme()

    const player = useVideoPlayer(uri, (p) => {
        // 必须设置这个间隔，否则不会发 timeUpdate 事件，进度条不会动
        p.timeUpdateEventInterval = 0.5
        p.loop = false
        if (autoPlay) p.play()
    })

    const { status } = useEvent(player, 'statusChange', { status: player.status })
    const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing })
    const { currentTime } = useEvent(player, 'timeUpdate', {
        currentTime: player.currentTime,
        bufferedPosition: 0,
        currentLiveTimestamp: null,
        currentOffsetFromLive: null,
    })
    const { playbackRate } = useEvent(player, 'playbackRateChange', {
        playbackRate: player.playbackRate,
        oldPlaybackRate: player.playbackRate,
    })

    // duration 只在源加载完成后才有值，statusChange 时读一次
    const [duration, setDuration] = useState(0)
    useEffect(() => {
        if (status === 'readyToPlay' && player.duration > 0) setDuration(player.duration)
    }, [status, player])

    // 换源时重置
    useEffect(() => {
        setDuration(0)
    }, [uri])

    // 首次可播放时接续外部传入的进度（全屏切换会重新挂载组件）
    const restoredRef = useRef(false)
    useEffect(() => {
        if (restoredRef.current) return
        if (status !== 'readyToPlay') return
        restoredRef.current = true
        if (startTime > 0.5) player.seekBy(startTime - player.currentTime)
    }, [status, startTime, player])

    // 把进度报给外部
    useEffect(() => {
        if (currentTime > 0) onProgress?.(currentTime)
    }, [currentTime, onProgress])

    // ---------- 控件显隐 ----------
    // 两段式：mounted 控制是否在树里，fade 控制透明度。
    // 淡出结束后才真正卸载 —— 只设 opacity:0 会留下一堆"看不见但能聚焦"的元素，
    // 遥控器按下去像什么都没选中，这是 TV 上很常见的坑。
    const [controlsMounted, setControlsMounted] = useState(true)
    const fadeAnim = useRef(new Animated.Value(1)).current
    const hideTimer = useRef<any>(null)

    const clearHideTimer = () => {
        if (hideTimer.current) {
            clearTimeout(hideTimer.current)
            hideTimer.current = null
        }
    }

    const wakeControls = useCallback(() => {
        clearHideTimer()
        setControlsMounted(true)
        Animated.timing(fadeAnim, {
            toValue: 1,
            duration: FADE_IN_MS,
            useNativeDriver: true,
        }).start()
        // 只有全屏才自动隐藏；非全屏只剩一个播放按钮，一直留着
        if (!fullscreen) return
        hideTimer.current = setTimeout(() => {
            hideTimer.current = null
            Animated.timing(fadeAnim, {
                toValue: 0,
                duration: FADE_OUT_MS,
                useNativeDriver: true,
            }).start(({ finished }) => {
                if (finished) setControlsMounted(false)
            })
        }, AUTO_HIDE_MS)
    }, [fullscreen, fadeAnim])

    // 进出全屏都重新起一轮计时
    useEffect(() => {
        wakeControls()
        return clearHideTimer
    }, [wakeControls])

    // 焦点是否落在进度条上 —— 决定左右键是调进度还是移动焦点
    const [progressFocused, setProgressFocused] = useState(false)

    // ---------- 操作 ----------
    const togglePlay = useCallback(() => {
        wakeControls()
        if (player.playing) player.pause()
        else player.play()
    }, [player, wakeControls])

    const seekBy = useCallback((delta: number) => {
        wakeControls()
        player.seekBy(delta)
    }, [player, wakeControls])

    const cycleRate = useCallback(() => {
        wakeControls()
        const idx = RATES.findIndex((r) => Math.abs(r - player.playbackRate) < 0.01)
        const next = RATES[(idx + 1) % RATES.length]
        player.playbackRate = next
    }, [player, wakeControls])

    // 进度条自己量宽度。不要复用别处量出来的宽度 —— 宽度对不上会导致点击换算
    // 成比例后被 clamp 到 1，一点右半边就 seek 到片尾。
    const [barWidth, setBarWidth] = useState(0)
    const handleBarPress = useCallback((e: any) => {
        wakeControls()
        if (duration <= 0 || barWidth <= 0) return
        const ratio = Math.max(0, Math.min(1, e.nativeEvent.locationX / barWidth))
        // 留 0.5s 余量，避免正好落在片尾立刻触发播放结束
        const target = Math.min(ratio * duration, Math.max(0, duration - 0.5))
        player.seekBy(target - player.currentTime)
    }, [duration, barWidth, player, wakeControls])

    const requestFullscreen = useCallback((next: boolean) => {
        wakeControls()
        onFullscreenChange?.(next)
    }, [onFullscreenChange, wakeControls])

    /**
     * 遥控器按键处理。
     *
     * 一、必须过滤事件类型：useTVEventHandler 也会收到 'focus' / 'blur'。控件淡出后
     * 被卸载 → 焦点转移 → 触发 focus/blur → 又把控件唤出来 → 3 秒后再隐藏，
     * 就变成"每三秒闪一下"的死循环。只有真实按键才算用户操作。
     *
     * 二、用 useCallback 包住：useTVEventHandler 的 effect 依赖是 [handleEvent]，
     * 传内联箭头会导致每次渲染都重新订阅（而 timeUpdate 每秒触发两次渲染）。
     */
    const onTVEvent = useCallback((evt: any) => {
        const t = evt?.eventType
        if (!t || t === 'focus' || t === 'blur' || t === 'pan') return
        // 同一次按键安卓会发 down/up 两条，只处理按下，否则一次按键走两遍
        if (evt.eventKeyAction === 1) return

        // 遥控器上的专用快进/快退键（含长按方向键）：任何时候都直接调进度
        if (t === 'fastForward' || t === 'longRight') { seekBy(BAR_SEEK_STEP); return }
        if (t === 'rewind' || t === 'longLeft') { seekBy(-BAR_SEEK_STEP); return }

        // 左右方向键调进度的两种情形：焦点落在进度条上，或工具条已隐藏
        //（此时焦点不在任何控件上）。进度条独占一行、左右没有别的可聚焦元素，
        // 所以安卓的几何寻焦不会把焦点从它身上带走。
        if (fullscreen && (t === 'right' || t === 'left') && (progressFocused || !controlsMounted)) {
            seekBy(t === 'right' ? BAR_SEEK_STEP : -BAR_SEEK_STEP)
            return
        }

        wakeControls()
    }, [fullscreen, progressFocused, controlsMounted, seekBy, wakeControls])

    useTVEventHandler(onTVEvent)

    const progressRatio = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0
    const rateLabel = `${Number.isInteger(playbackRate) ? playbackRate : playbackRate.toFixed(2).replace(/0$/, '')}x`

    return (
        <View style={[styles.root, fullscreen ? styles.rootFullscreen : styles.rootInline]}>
            {/* 视频层：始终关闭原生控件，全部由下面自绘 */}
            <VideoView
                style={styles.video}
                player={player}
                nativeControls={false}
                contentFit="contain"
                fullscreenOptions={{ enable: false }}
            />

            {/*
              视频表面。可聚焦性按状态切换：
              - 非全屏：可聚焦，画正常焦点框，OK 进全屏
              - 全屏 + 工具条已显示：不可聚焦。它是铺满整屏的矩形，会和工具栏按钮
                抢焦点，按钮的焦点框就出不来
              - 全屏 + 工具条已隐藏：**必须可聚焦**。此时它是屏幕上唯一的可聚焦元素，
                焦点落在它上面，按键才会送到 JS；否则整个组件一个焦点都没有，
                遥控器按任何键都不会有反应，工具条再也唤不回来。
              全屏时焦点框设为透明 —— 不要整块屏幕外围那圈边框。
            */}
            <FocusableView
                style={styles.videoTouch}
                focusId="video-surface"
                focusBorderRadius={8}
                focusBorderColor={fullscreen ? 'transparent' : undefined}
                disabled={fullscreen && controlsMounted}
                onPress={() => {
                    // 全屏内点击画面只唤出工具条，不退出全屏 ——
                    // 退出只走「缩小」按钮或返回键这两条明确的路径。
                    if (fullscreen) {
                        wakeControls()
                        return
                    }
                    requestFullscreen(true)
                }}
            >
                <View />
            </FocusableView>

            {/* 封面 / 加载 / 出错 */}
            {status !== 'readyToPlay' && (
                <View style={styles.stateLayer} pointerEvents="none">
                    {!!poster && (
                        <Image
                            placeholder={{ uri: PLACEHOLDER_IMAGE_TV }}
                            source={{ uri: poster, headers: { Referer: 'https://m.douban.com/' } }}
                            style={styles.posterImage}
                            contentFit="cover"
                            placeholderContentFit="cover"
                        />
                    )}
                    {status === 'loading' && (
                        <View style={styles.stateCenter}>
                            <ActivityIndicator size="large" color={theme.accent} />
                            <Text style={styles.stateText}>正在加载…</Text>
                        </View>
                    )}
                    {status === 'error' && (
                        <View style={styles.stateCenter}>
                            <Frown size={28} color={DANGER_COLOR} />
                            <Text style={[styles.stateText, { color: DANGER_COLOR }]}>视频播放出错</Text>
                        </View>
                    )}
                </View>
            )}

            {/* 顶部标题：仅全屏且控件可见时显示 */}
            {fullscreen && controlsMounted && !!title && (
                <Animated.View style={[styles.topBar, { opacity: fadeAnim }]} pointerEvents="none">
                    <Text style={styles.topTitle} numberOfLines={1}>{title}</Text>
                </Animated.View>
            )}

            {/* 控件条：完整工具栏只在全屏出现；非全屏只留播放/暂停 */}
            {controlsMounted && !fullscreen && (
                <Animated.View style={[styles.inlineCtrl, { opacity: fadeAnim }]}>
                    <FocusRegion id="video-inline" autoFocus style={styles.inlineCtrlRow}>
                        <FocusableView style={[styles.btn, styles.playBtn]} focusBorderRadius={16} focusBorderColor={SECONDARY_COLOR} focusId="play" onPress={togglePlay}>
                            {isPlaying
                                ? <Pause size={16} color="#fff" fill="#fff" />
                                : <Play size={16} color="#fff" fill="#fff" />}
                        </FocusableView>
                    </FocusRegion>
                </Animated.View>
            )}

            {controlsMounted && fullscreen && (
                <Animated.View style={[styles.controlsWrap, { opacity: fadeAnim }]}>
                    {/* 进度条：焦点态不画方框，改成放大圆点（见 barThumbFocused） */}
                    <FocusableView
                        style={styles.barTouch}
                        focusId="progress"
                        focusBorderColor="transparent"
                        onPress={handleBarPress}
                        onFocus={() => setProgressFocused(true)}
                        onBlur={() => setProgressFocused(false)}
                        onLayout={(e: any) => setBarWidth(e.nativeEvent.layout.width)}
                    >
                        <View style={[styles.barTrack, progressFocused && styles.barTrackFocused]}>
                            <View style={[styles.barFill, { width: `${progressRatio * 100}%` }]} />
                            <View style={[
                                styles.barThumb,
                                progressFocused && styles.barThumbFocused,
                                { left: `${progressRatio * 100}%` },
                            ]} />
                        </View>
                    </FocusableView>

                    {/*
                      只用 autoFocus，不加 initialFocus。initialFocus 会给
                      TVFocusGuideView 自己挂 hasTVPreferredFocus，焦点可能停在这层
                      容器上而不是落进子按钮 —— 表现就是按钮一直没有焦点框。
                      工具条挂载时全屏内没有其他可聚焦元素，安卓会自然聚焦第一个子元素。
                    */}
                    <FocusRegion id="video-controls" autoFocus style={styles.btnRow}>
                        <FocusableView style={styles.btn} focusBorderRadius={16} focusId="back10" onPress={() => seekBy(-SEEK_STEP)}>
                            <RotateCcw size={15} color="#fff" />
                            <Text style={styles.btnLabel}>{SEEK_STEP}s</Text>
                        </FocusableView>

                        <FocusableView style={[styles.btn, styles.playBtn]} focusBorderRadius={16} focusBorderColor={SECONDARY_COLOR} focusId="play" onPress={togglePlay}>
                            {isPlaying
                                ? <Pause size={16} color="#fff" fill="#fff" />
                                : <Play size={16} color="#fff" fill="#fff" />}
                        </FocusableView>

                        <FocusableView style={styles.btn} focusBorderRadius={16} focusId="fwd10" onPress={() => seekBy(SEEK_STEP)}>
                            <RotateCw size={15} color="#fff" />
                            <Text style={styles.btnLabel}>{SEEK_STEP}s</Text>
                        </FocusableView>

                        <Text style={styles.timeText}>
                            {formatTime(currentTime)} / {formatTime(duration)}
                        </Text>

                        <View style={styles.spacer} />

                        <FocusableView style={styles.btn} focusBorderRadius={16} focusId="rate" onPress={cycleRate}>
                            <Gauge size={14} color="#fff" />
                            <Text style={styles.btnLabel}>{rateLabel}</Text>
                        </FocusableView>

                        <FocusableView style={styles.btn} focusBorderRadius={16} focusId="fullscreen" onPress={() => requestFullscreen(!fullscreen)}>
                            {fullscreen ? <Minimize2 size={15} color="#fff" /> : <Maximize2 size={15} color="#fff" />}
                        </FocusableView>
                    </FocusRegion>
                </Animated.View>
            )}
        </View>
    )
}

export default TvVideoPlayer

const styles = StyleSheet.create({
    root: {
        overflow: 'hidden',
        backgroundColor: '#000',
        position: 'relative',
    },
    // 内联形态：交给父容器决定尺寸
    rootInline: {
        flex: 1,
        borderRadius: 8,
    },
    // 全屏形态：这一层就是"全屏节点"，不走原生全屏
    rootFullscreen: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        borderRadius: 0,
        zIndex: 2000,
    },
    video: {
        width: '100%',
        height: '100%',
    },
    // 覆盖整个视频的点击层，垫在控件下面
    videoTouch: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 1,
    },
    stateLayer: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0,0,0,0.55)',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 2,
    },
    posterImage: {
        position: 'absolute',
        width: '100%',
        height: '100%',
    },

    stateCenter: {
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
    },
    stateText: {
        color: '#fff',
        fontSize: 14,
    },
    topBar: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        paddingHorizontal: 24,
        paddingTop: 14,
        alignItems: 'center',
        zIndex: 3,
    },
    topTitle: {
        color: '#fff',
        fontSize: 13,
        fontWeight: '600',
        textAlign: 'center',
        // 没有背景条了，靠文字阴影保证在亮画面上也看得清
        textShadowColor: 'rgba(0,0,0,0.9)',
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 4,
    },
    controlsWrap: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        paddingHorizontal: 20,
        paddingTop: 10,
        paddingBottom: 10,
        backgroundColor: 'rgba(0,0,0,0.45)',
        zIndex: 4,
    },
    // 进度条热区做高一点，3px 的条子在触摸端点不中
    barTouch: {
        height: 16,
        justifyContent: 'center',
        marginBottom: 2,
    },
    barTrack: {
        height: 4,
        borderRadius: 2,
        backgroundColor: 'rgba(255,255,255,0.25)',
        position: 'relative',
    },

    barFill: {
        height: '100%',
        borderRadius: 2,
        backgroundColor: PRIMARY_COLOR_HEX,
    },
    barThumb: {
        position: 'absolute',
        top: -4,
        width: 12,
        height: 12,
        borderRadius: 6,
        marginLeft: -6,
        backgroundColor: PRIMARY_COLOR_HEX,
    },
    // 进度条的焦点态用"放大的圆点 + 白圈"表示，而不是给整条画一个方框
    barThumbFocused: {
        top: -8,
        width: 20,
        height: 20,
        borderRadius: 10,
        marginLeft: -10,
        borderWidth: 3,
        borderColor: '#fff',
        backgroundColor: SECONDARY_COLOR,
    },
    // 焦点态把轨道也加粗一点，给一个整体的"选中了"提示
    barTrackFocused: {
        height: 6,
        borderRadius: 3,
    },
    btnRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
    },
    btn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        paddingHorizontal: 8,
        paddingVertical: 5,
        borderRadius: 16,
        backgroundColor: 'rgba(255,255,255,0.12)',
    },
    playBtn: {
        paddingHorizontal: 10,
        backgroundColor: PRIMARY_COLOR_HEX,
    },
    btnLabel: {
        color: '#fff',
        fontSize: 11,
        fontWeight: '500',
    },
    timeText: {
        color: '#fff',
        fontSize: 11,
        marginLeft: 8,
        fontVariant: ['tabular-nums'],
    },
    spacer: {
        flex: 1,
    },
    // 非全屏：只在左下角浮一个播放/暂停，不铺整条背景
    inlineCtrl: {
        position: 'absolute',
        left: 12,
        bottom: 12,
        zIndex: 4,
    },
    inlineCtrlRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
})
