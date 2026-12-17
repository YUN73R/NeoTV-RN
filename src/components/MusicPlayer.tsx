import React, { useEffect, useRef, useState, useCallback } from 'react'
import { View, Text, StyleSheet, Animated, Dimensions, Platform, ScrollView, ActivityIndicator, Easing } from 'react-native'
import { Image } from 'expo-image'
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio'
import {
    Play, Pause, SkipBack, SkipForward,
    List, Music, ChevronDown, ChevronUp, Disc3, Video, Music2,
} from 'lucide-react-native'
import { useMusic, Song, LyricLine } from '../context/MusicContext'
import { useTheme } from '../context/ThemeContext'
import { musicURL } from '../config/config'
import { getSongUrl, getLyrics, findLyricIndex, QUALITY_LABELS, getAvailableQualities } from '../services/musicService'
import { useAuth } from '../context/AuthContext'
import FocusableView from '../layouts/FocusableView'
import FocusRegion, { FocusTrap } from '../focus/FocusRegion'
import SongTags from './SongTags'

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window')

const formatTime = (seconds: number): string => {
    if (!seconds || seconds < 0) return '00:00'
    const m = Math.floor(seconds / 60)
    const s = Math.floor(seconds % 60)
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

const getCoverUrl = (song: Song): string => {
    if (song.cover) return song.cover
    if (song.albumMid) {
        return `${musicURL.pic}T002R300x300M000${song.albumMid}_1.jpg`
    }
    return ''
}

// 判断歌曲是否有MV（mv.vid非空 或 mvid>0）
const hasMv = (song: Song | null): boolean => {
    if (!song) return false
    if (typeof song.mv === 'object' && song.mv?.vid) return true
    if (typeof song.mv === 'number' && song.mv > 0) return true
    if (song.mvid && song.mvid > 0) return true
    return false
}

const DiscView: React.FC<{
    coverUrl: string
    size: number
    isPlaying: boolean
}> = ({ coverUrl, size, isPlaying }) => {
    const spinAnim = useRef(new Animated.Value(0)).current

    useEffect(() => {
        if (!isPlaying) {
            spinAnim.stopAnimation()
            return
        }
        let cancelled = false
        let loop: Animated.CompositeAnimation | null = null
        // 从当前角度接着转，而不是每次恢复播放都跳回 0°
        spinAnim.stopAnimation((current: number) => {
            if (cancelled) return
            const start = typeof current === 'number' ? current % 1 : 0
            spinAnim.setValue(start)
            loop = Animated.loop(
                Animated.timing(spinAnim, {
                    toValue: start + 1,
                    duration: 20000,
                    // 必须显式指定 linear：Animated.timing 默认 easing 是
                    // Easing.inOut(Easing.ease)，配 20s 的 loop 会让唱片每圈
                    // 从静止加速、再减速到完全停住，再硬跳回起点，看起来就是"不转了"
                    easing: Easing.linear,
                    useNativeDriver: true,
                })
            )
            loop.start()
        })
        return () => {
            cancelled = true
            loop?.stop()
            spinAnim.stopAnimation()
        }
    }, [isPlaying, spinAnim])

    const spin = spinAnim.interpolate({
        inputRange: [0, 1],
        outputRange: ['0deg', '360deg'],
    })

    return (
        <Animated.View style={[styles.discContainer, { width: size, height: size, transform: [{ rotate: spin }] }]}>
            <View style={styles.discOuter}>
                {coverUrl ? (
                    <Image
                        style={[styles.discImage, { width: size - 40, height: size - 40 }]}
                        source={{ uri: coverUrl }}
                        contentFit="cover"
                        placeholderContentFit="cover"
                    />
                ) : (
                    <View style={[styles.discPlaceholder, { width: size - 40, height: size - 40 }]}>
                        <Disc3 size={size / 3} color="#666" />
                    </View>
                )}
                <View style={[styles.discCenter, { width: size * 0.18, height: size * 0.18 }]} />
            </View>
        </Animated.View>
    )
}

const LyricsView: React.FC<{
    lyrics: LyricLine[]
    currentIndex: number
    onSeek: (index: number) => void
}> = ({ lyrics, currentIndex, onSeek }) => {
    const scrollRef = useRef<ScrollView>(null)
    const [containerHeight, setContainerHeight] = useState(0)
    const lineHeight = 28
    const padVertical = containerHeight / 2 - lineHeight
    // 上一个 currentIndex，用于区分"新歌首行"和"自然推进"
    const prevIndexRef = useRef(-1)
    // 手动 seek 标记：seek 后可能触发多次 currentIndex 变化，全部跳过动画
    const seekingRef = useRef(false)

    const getScrollY = (index: number) =>
        padVertical + index * lineHeight - containerHeight / 2 + lineHeight / 2

    const scrollToIndex = (index: number, animated: boolean) => {
        if (scrollRef.current && containerHeight > 0 && index >= 0) {
            scrollRef.current.scrollTo({ y: getScrollY(index), animated })
        }
    }

    // lyrics 变化（切歌）：重置 prevIndex，不滚动（等 currentIndex 从 -1 变 0 时再定位）
    useEffect(() => {
        prevIndexRef.current = -1
    }, [lyrics])

    // currentIndex 变化：根据来源决定动画方式
    useEffect(() => {
        // 手动 seek 后的连续变化：全部无动画跳过
        if (seekingRef.current) {
            scrollToIndex(currentIndex, false)
            // seek 后短时间内继续吞掉 currentTime 回调引起的 index 变化
            setTimeout(() => { seekingRef.current = false }, 300)
            prevIndexRef.current = currentIndex
            return
        }

        // 新歌首行（prevIndex === -1）：无动画定位
        if (prevIndexRef.current === -1 && currentIndex >= 0) {
            scrollToIndex(currentIndex, false)
            prevIndexRef.current = currentIndex
            return
        }

        // 自然推进：平滑动画
        if (currentIndex >= 0 && currentIndex !== prevIndexRef.current) {
            scrollToIndex(currentIndex, true)
        }
        prevIndexRef.current = currentIndex
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentIndex, containerHeight])

    if (lyrics.length === 0) {
        return (
            <View style={styles.lyricsEmpty}>
                <Music size={32} color="#666" />
                <Text style={styles.lyricsEmptyText}>暂无歌词</Text>
            </View>
        )
    }

    return (
        <ScrollView
            ref={scrollRef}
            style={styles.lyricsScroll}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingVertical: padVertical > 0 ? padVertical : 0 }}
            onLayout={(e) => setContainerHeight(e.nativeEvent.layout.height)}
        >
            {lyrics.map((line, index) => (
                <FocusableView
                    key={index}
                    onPress={() => {
                        // 手动点击：标记 seeking，无动画跳转
                        seekingRef.current = true
                        scrollToIndex(index, false)
                        onSeek(index)
                    }}
                    style={{ height: lineHeight, justifyContent: 'center' }}
                >
                    <Text
                        style={[
                            styles.lyricLine,
                            index === currentIndex && styles.lyricLineActive,
                        ]}
                    >
                        {line.text}
                    </Text>
                </FocusableView>
            ))}
        </ScrollView>
    )
}

const PlaylistView: React.FC<{
    songs: Song[]
    currentIndex: number
    onSelect: (index: number) => void
    onClose: () => void
}> = ({ songs, currentIndex, onSelect, onClose }) => {
    const { theme, themeMode } = useTheme()

    return (
        <View style={styles.playlistContainer}>
            <View style={[styles.playlistHeader, { borderBottomColor: theme.border }]}>
                <Text style={[styles.playlistTitle, { color: theme.text }]}>
                    播放列表 ({songs.length})
                </Text>
                <FocusableView onPress={onClose} style={styles.playlistClose}>
                    <Text style={[styles.playlistCloseText, { color: theme.textSecondary }]}>关闭</Text>
                </FocusableView>
            </View>
            <ScrollView style={styles.playlistScroll} showsVerticalScrollIndicator={false}>
                {songs.map((song, index) => (
                    <FocusableView
                        key={song.songId || index}
                        style={[
                            styles.playlistItem,
                            {
                                backgroundColor: index === currentIndex
                                    ? (themeMode === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)')
                                    : 'transparent'
                            }
                        ]}
                        onPress={() => onSelect(index)}
                        focusBorderRadius={6}
                    >
                        <Text style={[
                            styles.playlistIndex,
                            { color: index === currentIndex ? theme.accent : theme.textSecondary }
                        ]}>
                            {String(index + 1).padStart(2, '0')}
                        </Text>
                        <View style={styles.playlistItemInfo}>
                            <View style={styles.playlistItemTitleRow}>
                                <Text style={[
                                    styles.playlistItemTitle,
                                    { color: theme.text }
                                ]} numberOfLines={1}>
                                    {song.title}
                                </Text>
                                <SongTags song={song} />
                            </View>
                            <Text style={[
                                styles.playlistItemSinger,
                                { color: theme.textSecondary }
                            ]} numberOfLines={1}>
                                {song.singerName}
                            </Text>
                        </View>
                    </FocusableView>
                ))}
            </ScrollView>
        </View>
    )
}

interface MusicPlayerProps {
    onPlayMv?: (song: any) => void
    /** 打开专辑页（需要 song.albumMid） */
    onOpenAlbum?: (song: any) => void
    /** 打开歌手页（需要 song.singerMid） */
    onOpenSinger?: (song: any) => void
    /** 是否隐藏（MV 模式下隐藏 UI，但不卸载组件，保留播放进度） */
    hidden?: boolean
}

const MusicPlayer: React.FC<MusicPlayerProps> = ({ onPlayMv, onOpenAlbum, onOpenSinger, hidden = false }) => {
    const { state, togglePlay, nextSong, prevSong, seekTo, setProgress,
        setDuration, toggleFullscreen,
        togglePlaylist, setCurrentLyric, setLyrics,
        playSong, setQuality, toggleQualityPicker } = useMusic()
    const { theme, themeMode } = useTheme()
    const { auth } = useAuth()

    const [audioUrl, setAudioUrl] = useState<string | null>(null)
    const [isTrial, setIsTrial] = useState(false)
    const [switchingQuality, setSwitchingQuality] = useState(false)
    const player = useAudioPlayer(audioUrl || undefined)
    const status = useAudioPlayerStatus(player)

    const [progressPercent, setProgressPercent] = useState(0)
    const [progressBarWidth, setProgressBarWidth] = useState(0)

    // Animations: mini slide-up, fullscreen fade + scale
    const miniSlideAnim = useRef(new Animated.Value(0)).current
    const fullscreenFadeAnim = useRef(new Animated.Value(0)).current
    const fullscreenScaleAnim = useRef(new Animated.Value(0.92)).current
    const prevSongRef = useRef<string | null>(null)

    const coverUrl = state.currentSong ? getCoverUrl(state.currentSong) : ''

    // 歌曲变化时：获取播放URL和歌词
    useEffect(() => {
        if (!state.currentSong) {
            setAudioUrl(null)
            return
        }
        const song = state.currentSong
        const songId = song.songId
        let cancelled = false

        // 立即重置本地状态与全局状态，避免上一首残留影响新歌
        setAudioUrl(null)
        setIsTrial(false)
        setLyrics([])
        setCurrentLyric(-1)
        setProgress(0)
        setDuration(0)

        // 获取播放URL（带登录信息）
        const authInfo = auth ? { uin: auth.uin, qmKeyst: auth.qmKeyst } : undefined
        getSongUrl(songId!, 'auto', authInfo).then((result) => {
            if (cancelled) return
            const url = typeof result === 'string' ? result : result?.url
            const trial = typeof result === 'string' ? false : !!result?.isTrial
            const quality = typeof result === 'string' ? '' : result?.quality || ''
            setAudioUrl(url || null)
            setIsTrial(trial)
            setQuality(quality, trial)
        })

        // 获取歌词
        getLyrics(songId).then(lyrics => {
            if (cancelled) return
            // 再次校验当前歌曲仍是本请求发起时的歌曲
            if (state.currentSong?.songId !== songId) return
            setLyrics(lyrics)
        })

        return () => { cancelled = true }
    }, [state.currentSong?.songId, auth?.uin, auth?.qmKeyst])

    // 切换音质：重新获取 URL（保留当前进度以便无缝切换）
    const handleSwitchQuality = useCallback(async (quality: string) => {
        if (!state.currentSong?.songId || switchingQuality) return
        if (quality === state.currentQuality) {
            toggleQualityPicker(false)
            return
        }
        setSwitchingQuality(true)
        try {
            const authInfo = auth ? { uin: auth.uin, qmKeyst: auth.qmKeyst } : undefined
            const currentPos = status.currentTime || 0
            const result = await getSongUrl(state.currentSong.songId, quality, authInfo)
            if (result.url) {
                setAudioUrl(result.url)
                setIsTrial(result.isTrial)
                setQuality(result.quality, result.isTrial)
                // 等待新音频加载完成后跳到原进度（expo-audio 中 currentTime 只读，必须用 seekTo）
                const targetPos = currentPos
                let retries = 0
                const trySeek = () => {
                    retries++
                    try {
                        if (player?.isLoaded) {
                            player.seekTo(targetPos)
                            seekTo(targetPos)
                        } else if (retries < 8) {
                            setTimeout(trySeek, 250)
                        }
                    } catch (e) {
                        console.warn('seek after switchQuality failed:', e)
                    }
                }
                setTimeout(trySeek, 300)
            }
        } catch (e) {
            console.error('switchQuality error:', e)
        } finally {
            setSwitchingQuality(false)
            setTimeout(() => toggleQualityPicker(false), 500)
        }
    }, [state.currentSong, state.currentQuality, auth, switchingQuality, status.currentTime, status.isLoaded, seekTo, player, setQuality, toggleQualityPicker])

    // 播放/暂停控制
    useEffect(() => {
        if (!audioUrl) return
        if (state.isPlaying) {
            player.play()
        } else {
            player.pause()
        }
    }, [state.isPlaying, audioUrl, player])

    // 音频加载完成后：按当前 isPlaying 决定播放或暂停
    // 防止 useAudioPlayer 加载新源后自动播放（即使 isPlaying 为 false）
    useEffect(() => {
        if (audioUrl && status.isLoaded) {
            if (state.isPlaying) {
                player.play()
            } else {
                player.pause()
            }
        }
    }, [status.isLoaded, audioUrl, state.isPlaying, player])

    // 更新进度和时长（仅在音频加载完成后才推送，避免旧实例状态污染新歌）
    useEffect(() => {
        if (!audioUrl || !status.isLoaded) return
        if (status.currentTime != null) {
            setProgress(status.currentTime)
        }
        if (status.duration != null && status.duration > 0) {
            setDuration(status.duration)
        }
    }, [status.currentTime, status.duration, status.isLoaded, audioUrl])

    // 同步歌词
    useEffect(() => {
        if (state.lyrics.length > 0 && status.currentTime != null && status.isLoaded) {
            const idx = findLyricIndex(state.lyrics, status.currentTime)
            if (idx !== state.currentLyricIndex) {
                setCurrentLyric(idx)
            }
        }
    }, [status.currentTime, state.lyrics, state.currentLyricIndex, setCurrentLyric, status.isLoaded])

    // 播放结束时自动下一首
    useEffect(() => {
        if (status.didJustFinish) {
            nextSong()
        }
    }, [status.didJustFinish, nextSong])

    // Animate mini player in when a song first appears
    useEffect(() => {
        if (!state.currentSong) {
            miniSlideAnim.setValue(0)
            prevSongRef.current = null
            return
        }
        const songKey = String(state.currentSong.songId || '')
        if (prevSongRef.current !== songKey) {
            prevSongRef.current = songKey
            // Only slide-in once (not on every song change, fullscreen handles that)
            if (!state.isFullscreen) {
                Animated.timing(miniSlideAnim, {
                    toValue: 1,
                    duration: 280,
                    useNativeDriver: true,
                }).start()
            }
        }
    }, [state.currentSong, state.isFullscreen, miniSlideAnim])

    // Animate mini slide out when going fullscreen, slide back in when returning
    useEffect(() => {
        if (!state.currentSong) return
        if (state.isFullscreen) {
            Animated.timing(miniSlideAnim, {
                toValue: 0,
                duration: 180,
                useNativeDriver: true,
            }).start()
        } else {
            Animated.timing(miniSlideAnim, {
                toValue: 1,
                duration: 220,
                useNativeDriver: true,
            }).start()
        }
    }, [state.isFullscreen, miniSlideAnim])

    // Animate fullscreen fade + scale in/out
    useEffect(() => {
        if (state.isFullscreen) {
            // Reset then animate in
            fullscreenFadeAnim.setValue(0)
            fullscreenScaleAnim.setValue(0.92)
            Animated.parallel([
                Animated.timing(fullscreenFadeAnim, {
                    toValue: 1,
                    duration: 300,
                    useNativeDriver: true,
                }),
                Animated.timing(fullscreenScaleAnim, {
                    toValue: 1,
                    duration: 300,
                    useNativeDriver: true,
                }),
            ]).start()
        } else {
            // 同时 fade-out + scale-down，与 mini slide-in 并行
            Animated.parallel([
                Animated.timing(fullscreenFadeAnim, {
                    toValue: 0,
                    duration: 180,
                    useNativeDriver: true,
                }),
                Animated.timing(fullscreenScaleAnim, {
                    toValue: 0.92,
                    duration: 180,
                    useNativeDriver: true,
                }),
            ]).start()
        }
    }, [state.isFullscreen, fullscreenFadeAnim, fullscreenScaleAnim])

    // 进度条百分比 — 只在实际值变化时更新，避免重复触发渲染
    useEffect(() => {
        const next = state.duration > 0 ? (state.progress / state.duration) * 100 : 0
        setProgressPercent((prev) => (prev === next ? prev : next))
    }, [state.progress, state.duration])

    const handleProgressPress = (e: any) => {
        if (state.duration <= 0 || progressBarWidth === 0) return
        const x = e.nativeEvent.locationX
        const ratio = Math.max(0, Math.min(1, x / progressBarWidth))
        // 留 0.25s 余量：正好 seek 到 duration 会立刻触发"播放结束"，从而自动跳下一首
        const targetTime = Math.min(ratio * state.duration, Math.max(0, state.duration - 0.25))
        seekTo(targetTime)
        player.seekTo(targetTime)
    }

    const handlePrev = () => {
        if (state.progress > 3) {
            player.seekTo(0)
            seekTo(0)
        } else {
            prevSong()
        }
    }

    if (!state.currentSong) return null

    const miniOpacity = miniSlideAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [0, 1],
    })
    const miniTranslateY = miniSlideAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [120, 0],
    })

    return (
        <>
            {/* Mini player - 始终挂载，通过 opacity/translateY 控制可见性 */}
            <MiniPlayer
                state={state}
                togglePlay={togglePlay}
                toggleFullscreen={toggleFullscreen}
                handlePrev={handlePrev}
                nextSong={nextSong}
                handleProgressPress={handleProgressPress}
                progressPercent={progressPercent}
                coverUrl={coverUrl}
                theme={theme}
                themeMode={themeMode}
                animStyle={{
                    opacity: Animated.multiply(miniOpacity, hidden ? 0 : 1),
                    transform: [
                        { translateY: Animated.add(miniTranslateY, hidden ? 1000 : 0) }
                    ],
                }}
                isTrial={isTrial}
                onPlayMv={onPlayMv}
                hasMv={hasMv(state.currentSong)}
                pointerEvents={state.isFullscreen || hidden ? 'none' : 'auto'}
                lyrics={state.lyrics}
                currentLyricIndex={state.currentLyricIndex}
            />

            {/* Fullscreen player - 始终挂载，通过 opacity/scale 控制可见性 */}
            <Animated.View
                style={[
                    styles.fullscreenContainer,
                    {
                        opacity: Animated.multiply(fullscreenFadeAnim, hidden ? 0 : 1),
                        transform: [
                            { scale: fullscreenScaleAnim },
                            { translateY: hidden ? 10000 : 0 },
                        ],
                    },
                ]}
                pointerEvents={state.isFullscreen && !hidden ? 'auto' : 'none'}
            >
                <View style={[styles.fullscreenBg, { backgroundColor: theme.background }]}>
                    {coverUrl && (
                        <Image
                            style={styles.fullscreenBgImage}
                            source={{ uri: coverUrl }}
                            contentFit="cover"
                            placeholderContentFit="cover"
                            blurRadius={80}
                        />
                    )}
                    <View style={[styles.fullscreenBgOverlay, { backgroundColor: theme.background }]} />
                </View>

                <View style={styles.fullscreenContent}>
                    {/* Compact top bar */}
                    <View style={styles.compactTopBar}>
                        <FocusableView onPress={toggleFullscreen} style={styles.compactTopBtn}>
                            <ChevronDown size={18} color={theme.textSecondary} />
                        </FocusableView>
                        <View style={styles.compactTopInfo}>
                            <Text style={[styles.compactTopTitle, { color: theme.text }]} numberOfLines={1}>
                                {state.currentSong.title}
                            </Text>
                            <SongTags song={state.currentSong} />
                            {isTrial && (
                                <View style={styles.trialTag}>
                                    <Text style={styles.trialTagText}>仅试听</Text>
                                </View>
                            )}
                            <Text style={styles.compactTopSep}>&nbsp;·&nbsp;</Text>
                            {/* 歌手名可点，进歌手页；没有 singerMid 的歌曲退化成纯文本 */}
                            {state.currentSong.singerMid ? (
                                <FocusableView
                                    style={styles.compactTopArtistWrap}
                                    onPress={() => onOpenSinger?.(state.currentSong)}
                                    focusBorderRadius={4}
                                    focusId="open-singer"
                                >
                                    <Text style={[styles.compactTopArtist, { color: theme.textSecondary }]} numberOfLines={1}>
                                        {state.currentSong.singerName}
                                    </Text>
                                </FocusableView>
                            ) : (
                                <Text style={[styles.compactTopArtist, { color: theme.textSecondary }]} numberOfLines={1}>
                                    {state.currentSong.singerName}
                                </Text>
                            )}
                        </View>
                        <View style={styles.compactTopRight} />
                    </View>

                    {/* Main area */}
                    <View style={styles.mainArea}>
                        {/* Left: Disc */}
                        <View style={styles.discArea}>
                            {/* 专辑名放在唱片上方，点击进专辑页；没有 albumMid 时不渲染 */}
                            {!!state.currentSong.albumMid && !!state.currentSong.albumName && (
                                <FocusableView
                                    style={styles.albumLinkWrap}
                                    onPress={() => onOpenAlbum?.(state.currentSong)}
                                    focusBorderRadius={6}
                                    focusId="open-album"
                                >
                                    <Text
                                        style={[styles.albumLinkText, { color: theme.textSecondary }]}
                                        numberOfLines={1}
                                    >
                                        {state.currentSong.albumName}
                                    </Text>
                                </FocusableView>
                            )}
                            <DiscView
                                coverUrl={coverUrl}
                                size={Math.min(SCREEN_WIDTH * 0.5, SCREEN_HEIGHT * 0.5)}
                                isPlaying={state.isPlaying}
                            />
                        </View>

                        {/* Right: Lyrics (始终渲染，播放列表作为浮层覆盖在上面，避免歌词重新加载) */}
                        <View style={styles.infoArea}>
                            <View style={styles.infoContent}>
                                <LyricsView
                                    lyrics={state.lyrics}
                                    currentIndex={state.currentLyricIndex}
                                    onSeek={(index) => {
                                        if (state.lyrics[index]) {
                                            const time = state.lyrics[index].time
                                            player.seekTo(time)
                                            seekTo(time)
                                        }
                                        setCurrentLyric(index)
                                    }}
                                />
                                {state.showPlaylist && (
                                    <FocusTrap id="playlist" style={styles.playlistOverlay}>
                                        <PlaylistView
                                            songs={state.playlist}
                                            currentIndex={state.currentIndex}
                                            onSelect={(idx) => {
                                                const song = state.playlist[idx]
                                                setCurrentLyric(-1)
                                                seekTo(0)
                                                playSong(song, state.playlist, idx)
                                                setTimeout(() => togglePlaylist(), 500)
                                            }}
                                            onClose={togglePlaylist}
                                        />
                                    </FocusTrap>
                                )}
                            </View>
                        </View>
                    </View>

                    {/* Bottom controls */}
                    <FocusRegion id="controls" autoFocus style={[styles.bottomBar, { borderTopColor: theme.border }]}>
                        {/* Left: Playback controls */}
                        <View style={styles.bottomLeft}>
                            <FocusableView onPress={handlePrev} style={styles.ctrlBtn}>
                                <SkipBack size={20} color={theme.textSecondary} />
                            </FocusableView>
                            <FocusableView onPress={togglePlay} style={[styles.playBtn, { backgroundColor: theme.accent }]} focusBorderRadius={18}>
                                {state.isPlaying ? (
                                    <Pause size={20} color="white" fill="white" />
                                ) : (
                                    <Play size={20} color="white" fill="white" />
                                )}
                            </FocusableView>
                            <FocusableView onPress={nextSong} style={styles.ctrlBtn}>
                                <SkipForward size={20} color={theme.textSecondary} />
                            </FocusableView>
                        </View>

                        {/* Center: Progress bar */}
                        <View style={styles.bottomCenter}>
                            <Text style={[styles.timeText, { color: theme.textSecondary }]}>
                                {formatTime(state.progress)}
                            </Text>
                            <FocusableView
                                style={styles.progressBar}
                                onPress={handleProgressPress}
                                onLayout={(e: any) => setProgressBarWidth(e.nativeEvent.layout.width)}
                            >
                                <View style={[styles.progressBg, { backgroundColor: themeMode === 'dark' ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.1)' }]}>
                                    <View style={[styles.progressFill, { width: `${progressPercent}%`, backgroundColor: theme.accent }]} />
                                </View>
                                <View style={[styles.progressThumb, { left: `${progressPercent}%`, backgroundColor: theme.accent }]} />
                            </FocusableView>
                            <Text style={[styles.timeText, { color: theme.textSecondary }]}>
                                {formatTime(state.duration)}
                            </Text>
                        </View>

                        {/* Right: Additional controls */}
                        <View style={styles.bottomRight}>
                            <FocusableView
                                onPress={() => toggleQualityPicker()}
                                style={[styles.ctrlBtn, styles.qualityBtn]}
                                focusBorderRadius={6}
                            >
                                <Music2 size={18} color={state.showQualityPicker ? theme.accent : theme.textSecondary} />
                                <Text style={[styles.qualityBtnText, { color: state.showQualityPicker ? theme.accent : theme.textSecondary }]}>
                                    {QUALITY_LABELS[state.currentQuality] || '音质'}
                                </Text>
                            </FocusableView>
                            {hasMv(state.currentSong) && (
                                <FocusableView onPress={() => onPlayMv?.(state.currentSong)} style={styles.ctrlBtn}>
                                    <Video size={20} color={theme.textSecondary} />
                                </FocusableView>
                            )}
                            <FocusableView onPress={togglePlaylist} style={styles.ctrlBtn}>
                                <List size={20} color={state.showPlaylist ? theme.accent : theme.textSecondary} />
                            </FocusableView>
                            <FocusableView onPress={toggleFullscreen} style={styles.ctrlBtn}>
                                <ChevronDown size={20} color={theme.textSecondary} />
                            </FocusableView>
                        </View>
                    </FocusRegion>
                </View>

                {/* 音质切换浮层 */}
                {state.showQualityPicker && state.currentSong && (
                    <QualityPicker
                        qualities={getAvailableQualities(state.currentSong.file)}
                        currentQuality={state.currentQuality}
                        isTrial={isTrial}
                        switching={switchingQuality}
                        theme={theme}
                        onSelect={handleSwitchQuality}
                        onClose={() => toggleQualityPicker(false)}
                    />
                )}
            </Animated.View>
        </>
    )
}

// 音质详细描述（含比特率/格式）
const QUALITY_DETAILS: Record<string, { label: string; desc: string; ext: string }> = {
    AI00: { label: 'Hi-Res', desc: '高清解析度 · FLAC', ext: '.flac' },
    F000: { label: '无损', desc: 'FLAC 无损音质', ext: '.flac' },
    O801: { label: '无损', desc: 'OGG 640kbps', ext: '.ogg' },
    M800: { label: 'HQ 高质', desc: 'MP3 320kbps', ext: '.mp3' },
    C600: { label: 'HQ 高质', desc: 'AAC 192kbps', ext: '.m4a' },
    M500: { label: '标准', desc: 'MP3 128kbps', ext: '.mp3' },
    C400: { label: '流畅', desc: 'AAC 96kbps', ext: '.m4a' },
    C200: { label: '低音质', desc: 'AAC 48kbps', ext: '.m4a' },
    RS02: { label: '试听片段', desc: '30秒试听', ext: '.mp3' },
}

interface QualityPickerProps {
    qualities: string[]
    currentQuality: string
    isTrial: boolean
    switching: boolean
    theme: any
    onSelect: (q: string) => void
    onClose: () => void
}

const QualityPicker: React.FC<QualityPickerProps> = ({
    qualities, currentQuality, isTrial, switching, theme, onSelect, onClose,
}) => {
    return (
        <View style={styles.qualityPickerOverlay}>
            <FocusableView
                style={styles.qualityPickerBackdrop}
                onPress={onClose}
            >
                <View />
            </FocusableView>
            <FocusTrap id="quality" style={[styles.qualityPickerPanel, { backgroundColor: 'rgba(20,20,20,0.6)', borderColor: theme.border }]}>
                <View style={styles.qualityPickerHeader}>
                    <Text style={[styles.qualityPickerTitle, { color: theme.text }]}>切换音质</Text>
                    {switching && <ActivityIndicator size="small" color={theme.accent} />}
                </View>
                <ScrollView style={{ maxHeight: SCREEN_HEIGHT * 0.55 }} showsVerticalScrollIndicator={false}>
                    {qualities.map((q) => {
                        const detail = QUALITY_DETAILS[q] || { label: q, desc: '', ext: '' }
                        const isActive = q === currentQuality && !isTrial
                        return (
                            <FocusableView
                                key={q}
                                style={[
                                    styles.qualityItem,
                                    { backgroundColor: isActive ? theme.accent + '20' : 'transparent' },
                                ]}
                                onPress={() => onSelect(q)}
                                focusBorderRadius={8}
                            >
                                <View style={styles.qualityItemLeft}>
                                    <Text style={[styles.qualityItemLabel, { color: isActive ? theme.accent : theme.text }]}>
                                        {detail.label}
                                    </Text>
                                    <Text style={[styles.qualityItemDesc, { color: theme.textTertiary }]}>
                                        {detail.desc}
                                    </Text>
                                </View>
                                {isActive && (
                                    <Text style={[styles.qualityItemActive, { color: theme.accent }]}>
                                        当前
                                    </Text>
                                )}
                            </FocusableView>
                        )
                    })}
                    {isTrial && (
                        <View style={[styles.trialNotice, { backgroundColor: theme.error + '15' }]}>
                            <Text style={[styles.trialNoticeText, { color: theme.error }]}>
                                当前为试听片段，登录 QQ 音乐后可播放完整版
                            </Text>
                        </View>
                    )}
                </ScrollView>
            </FocusTrap>
        </View>
    )
}

interface MiniPlayerProps {
    state: any
    togglePlay: () => void
    toggleFullscreen: () => void
    handlePrev: () => void
    nextSong: () => void
    handleProgressPress: (e: any) => void
    progressPercent: number
    coverUrl: string
    theme: any
    themeMode: string
    animStyle?: any
    isTrial: boolean
    onPlayMv?: (song: any) => void
    hasMv?: boolean
    pointerEvents?: 'auto' | 'none'
    lyrics: any[]
    currentLyricIndex: number
}

const MiniPlayer: React.FC<MiniPlayerProps> = ({
    state, togglePlay, toggleFullscreen, handlePrev, nextSong,
    handleProgressPress, progressPercent, coverUrl, theme, themeMode, animStyle,
    isTrial, onPlayMv, hasMv, pointerEvents = 'auto',
    lyrics, currentLyricIndex,
}) => {
    const currentLyricText =
        lyrics.length > 0 && currentLyricIndex >= 0 && lyrics[currentLyricIndex]
            ? lyrics[currentLyricIndex].text
            : (currentLyricIndex === -1 && lyrics[0] ? lyrics[0].text : '')

    return (
        <Animated.View
            style={[styles.miniContainer, { backgroundColor: theme.card }, animStyle]}
            pointerEvents={pointerEvents}
        >
            <FocusableView onPress={toggleFullscreen} style={styles.miniLeft}>
                {coverUrl ? (
                    <Image
                        style={styles.miniAlbumArt}
                        source={{ uri: coverUrl }}
                        contentFit="cover"
                        placeholderContentFit="cover"
                    />
                ) : (
                    <View style={[styles.miniAlbumArtPlaceholder, { backgroundColor: theme.backgroundSecondary }]}>
                        <Disc3 size={20} color={theme.textSecondary} />
                    </View>
                )}
                <View style={styles.miniInfo}>
                    <View style={styles.miniTitleRow}>
                        <Text style={[styles.miniTitle, { color: theme.text }]} numberOfLines={1}>
                            {state.currentSong?.title}
                        </Text>
                        {isTrial && (
                            <View style={styles.trialTag}>
                                <Text style={styles.trialTagText}>仅试听</Text>
                            </View>
                        )}
                    </View>
                    <Text style={[styles.miniArtist, { color: theme.textSecondary }]} numberOfLines={1}>
                        {state.currentSong?.singerName}
                    </Text>
                </View>
            </FocusableView>

            {/*
              歌词区同时充当"点击展开全屏"的热区：mini 条上除了右侧控制按钮
              和顶部 3px 进度条，其余地方点了都应该进全屏。
              这个 FocusableView 带 flex:1，是整行唯一会撑开的元素 —— 它必须
              无条件渲染，否则歌词没加载出来时撑开元素消失，miniLeft 和
              miniRight 会贴到一起，歌词到了又被推开，切歌就会抖一下。
            */}
            <FocusableView
                style={styles.miniLyricTouch}
                onPress={toggleFullscreen}
                focusBorderRadius={6}
                focusId="lyric-expand"
            >
                <Text
                    style={[styles.miniLyric, { color: theme.textTertiary }]}
                    numberOfLines={1}
                >
                    {currentLyricText}
                </Text>
            </FocusableView>

            {/*
              mini 条上的进度条只做展示，不可点。原来它是个带 onPress 的
              FocusableView，但 progressBarWidth 是**全屏播放器**那根进度条量出来的
              （更窄），而 mini 这根横跨整个屏宽 —— 点右半边时 x/progressBarWidth > 1，
              被 clamp 成 1，于是 seek 到 duration，歌曲立刻播完、自动跳下一首。
              何况它只有 3px 高，本来就不是可用的点击目标；TV 端 D-pad 按 OK 也拿不到
              有意义的 locationX。调进度统一在全屏播放器里做。
              pointerEvents="none" 还顺带把顶部这 3px 让给下面的元素（它是绝对定位
              铺满整条的，之前会挡住封面区和歌词热区最上面一条）。
            */}
            <View style={styles.miniProgressBar} pointerEvents="none">
                <View style={[styles.miniProgressBg, { backgroundColor: themeMode === 'dark' ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.1)' }]}>
                    <View style={[styles.miniProgressFill, { width: `${progressPercent}%`, backgroundColor: theme.accent }]} />
                </View>
            </View>

            <FocusRegion id="mini-controls" autoFocus style={styles.miniRight}>
                {hasMv && (
                    <FocusableView onPress={() => onPlayMv?.(state.currentSong)} style={styles.miniCtrlBtn}>
                        <Video size={18} color={theme.text} />
                    </FocusableView>
                )}
                <FocusableView onPress={handlePrev} style={styles.miniCtrlBtn}>
                    <SkipBack size={18} color={theme.text} />
                </FocusableView>
                <FocusableView onPress={togglePlay} style={[styles.miniPlayBtn, { backgroundColor: theme.accent }]} focusBorderRadius={18}>
                    {state.isPlaying ? (
                        <Pause size={18} color="white" fill="white" />
                    ) : (
                        <Play size={18} color="white" fill="white" />
                    )}
                </FocusableView>
                <FocusableView onPress={nextSong} style={styles.miniCtrlBtn}>
                    <SkipForward size={18} color={theme.text} />
                </FocusableView>
                <FocusableView onPress={toggleFullscreen} style={styles.miniCtrlBtn}>
                    <ChevronUp size={18} color={theme.text} />
                </FocusableView>
            </FocusRegion>
        </Animated.View>
    )
}

const styles = StyleSheet.create({
    fullscreenContainer: {
        position: 'absolute',
        top: 0, left: 0, right: 0, bottom: 0,
        zIndex: 1000,
    },
    fullscreenBg: {
        position: 'absolute',
        top: 0, left: 0, right: 0, bottom: 0,
    },
    fullscreenBgImage: {
        width: '100%',
        height: '100%',
        opacity: 0.6,
    },
    fullscreenBgOverlay: {
        position: 'absolute',
        top: 0, left: 0, right: 0, bottom: 0,
        opacity: 0.5,
    },
    fullscreenContent: {
        flex: 1,
        flexDirection: 'column',
    },
    compactTopBar: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 6,
    },
    compactTopBtn: {
        padding: 4,
    },
    compactTopInfo: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginHorizontal: 8,
    },
    compactTopTitle: {
        fontSize: 11,
        fontWeight: '500',
        marginRight: 4,
    },
    trialTag: {
        backgroundColor: '#ff6b6b',
        borderRadius: 3,
        paddingHorizontal: 4,
        paddingVertical: 1,
        marginLeft: 4,
    },
    trialTagText: {
        color: '#fff',
        fontSize: 9,
        fontWeight: 'bold',
    },
    compactTopSep: {
        fontSize: 11,
        color: '#666',
    },
    compactTopArtist: {
        fontSize: 11,
    },
    compactTopRight: {
        width: 26,
    },
    mainArea: {
        flex: 1,
        flexDirection: 'row',
        paddingHorizontal: 20,
        alignItems: 'center',
    },
    discArea: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    discContainer: {
        justifyContent: 'center',
        alignItems: 'center',
    },
    discOuter: {
        width: '100%',
        height: '100%',
        borderRadius: 999,
        backgroundColor: '#1a1a1a',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 4,
        borderColor: '#333',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.5,
        shadowRadius: 20,
        elevation: 10,
    },
    discImage: {
        borderRadius: 999,
    },
    discPlaceholder: {
        borderRadius: 999,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#2a2a2a',
    },
    discCenter: {
        position: 'absolute',
        borderRadius: 999,
        backgroundColor: '#1a1a1a',
        borderWidth: 2,
        borderColor: '#444',
    },
    infoArea: {
        flex: 1,
        alignSelf: 'stretch',
        marginLeft: 40,
        flexDirection: 'column',
    },
    infoContent: {
        flex: 1,
        overflow: 'hidden',
        position: 'relative',
    },
    lyricsScroll: {
        flex: 1,
    },
    lyricLine: {
        fontSize: 13,
        color: '#999',
        textAlign: 'center',
        lineHeight: 28,
    },
    lyricLineActive: {
        color: '#00ACD5',
        fontWeight: '600',
        fontSize: 15,
    },
    lyricsEmpty: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        gap: 10,
    },
    lyricsEmptyText: {
        color: '#666',
        fontSize: 14,
    },
    playlistContainer: {
        flex: 1,
    },
    playlistOverlay: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 10,
        borderRadius: 6,
        backgroundColor: 'rgba(20,20,20,0.8)',
    },
    playlistHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 5,
        borderBottomWidth: 1,
    },
    playlistTitle: {
        fontSize: 16,
        fontWeight: '600',
    },
    playlistClose: {
        padding: 4,
    },
    playlistCloseText: {
        fontSize: 14,
    },
    playlistScroll: {
        flex: 1,
        marginTop: 10,
    },
    playlistItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: 8,
        borderRadius: 6,
    },
    playlistIndex: {
        width: 30,
        fontSize: 14,
        fontWeight: '600',
    },
    playlistItemInfo: {
        flex: 1,
        marginLeft: 8,
    },
    playlistItemTitle: {
        fontSize: 14,
        fontWeight: '500',
        flexShrink: 1,
    },
    playlistItemTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    playlistItemSinger: {
        fontSize: 12,
        marginTop: 2,
    },
    playlistItemDuration: {
        fontSize: 12,
    },
    bottomBar: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 12,
        borderTopWidth: 1,
        paddingBottom: Platform.OS === 'ios' ? 40 : 12,
    },
    bottomLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-start',
        gap: 6,
        flexShrink: 0,
    },
    ctrlBtn: {
        padding: 8,
        justifyContent: 'center',
        alignItems: 'center',
    },
    ctrlBtnActive: {
        opacity: 1,
    },
    bottomCenter: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1,
    },
    bottomRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        flexShrink: 0,
    },
    progressBar: {
        flex: 1,
        height: 30,
        justifyContent: 'center',
        position: 'relative',
    },
    progressBg: {
        height: 4,
        borderRadius: 2,
        backgroundColor: 'rgba(255,255,255,0.2)',
    },
    progressFill: {
        height: '100%',
        borderRadius: 2,
    },
    progressThumb: {
        position: 'absolute',
        top: '50%',
        width: 10,
        height: 10,
        borderRadius: 5,
        marginTop: -5,
        marginLeft: -5,
    },
    timeText: {
        fontSize: 12,
        fontVariant: ['tabular-nums'],
        minWidth: 40,
        textAlign: 'center',
    },
    playBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        justifyContent: 'center',
        alignItems: 'center',
    },
    qualityBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 6,
        borderRadius: 6,
        gap: 4,
    },
    qualityBtnText: {
        fontSize: 11,
        fontWeight: '600',
    },
    // 音质切换浮层
    qualityPickerOverlay: {
        position: 'absolute',
        top: 0, left: 0, right: 0, bottom: 0,
        zIndex: 9999,
        justifyContent: 'center',
        alignItems: 'center',
    },
    qualityPickerBackdrop: {
        position: 'absolute',
        top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: 'rgba(0,0,0,0.5)',
    },
    qualityPickerPanel: {
        width: '70%',
        maxWidth: 360,
        maxHeight: SCREEN_HEIGHT * 0.75,
        borderRadius: 12,
        borderWidth: 1,
        padding: 20,
        zIndex: 2,
    },
    qualityPickerHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 16,
    },
    qualityPickerTitle: {
        fontSize: 16,
        fontWeight: 'bold',
    },
    qualityItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderRadius: 8,
        marginBottom: 4,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255,255,255,0.03)',
    },
    qualityItemLeft: {
        flex: 1,
    },
    qualityItemLabel: {
        fontSize: 14,
        fontWeight: '600',
    },
    qualityItemDesc: {
        fontSize: 11,
        marginTop: 2,
    },
    qualityItemActive: {
        fontSize: 12,
        fontWeight: 'bold',
    },
    trialNotice: {
        padding: 10,
        borderRadius: 6,
        marginTop: 8,
    },
    trialNoticeText: {
        fontSize: 11,
        textAlign: 'center',
    },

    // Mini player styles
    miniContainer: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        flexDirection: 'row',
        alignItems: 'center',
        // 兜底：即使中间的撑开元素以后又被改成条件渲染，两端也不会贴到一起
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        paddingVertical: 8,
        paddingBottom: Platform.OS === 'ios' ? 34 : 8,
        zIndex: 999,
    },
    miniLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flexShrink: 0,
    },
    miniAlbumArt: {
        width: 44,
        height: 44,
        borderRadius: 6,
    },
    miniAlbumArtPlaceholder: {
        width: 44,
        height: 44,
        borderRadius: 6,
        justifyContent: 'center',
        alignItems: 'center',
    },
    miniInfo: {
        flexShrink: 1,
        marginLeft: 10,
        marginRight: 16,
    },
    miniTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    miniTitle: {
        fontSize: 14,
        fontWeight: '500',
        flexShrink: 1,
    },
    miniArtist: {
        fontSize: 11,
        marginTop: 2,
    },
    miniLyricTouch: {
        flex: 1,
        alignSelf: 'stretch',
        justifyContent: 'center',
        marginRight: 12,
    },
    miniLyric: {
        fontSize: 12,
        textAlign: 'center',
    },
    // 全屏：唱片上方的专辑名入口
    albumLinkWrap: {
        maxWidth: '85%',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 6,
        marginBottom: 12,
        alignSelf: 'center',
    },
    albumLinkText: {
        fontSize: 12,
        fontWeight: '500',
        textAlign: 'center',
    },
    // 全屏顶栏：歌手名入口
    compactTopArtistWrap: {
        flexShrink: 1,
        paddingHorizontal: 4,
        paddingVertical: 2,
        borderRadius: 4,
    },
    miniProgressBar: {
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        height: 3,
    },
    miniProgressBg: {
        flex: 1,
        height: 3,
        backgroundColor: 'rgba(255,255,255,0.1)',
    },
    miniProgressFill: {
        height: '100%',
    },
    miniRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        flexShrink: 0,
    },
    miniCtrlBtn: {
        padding: 8,
    },
    miniPlayBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        justifyContent: 'center',
        alignItems: 'center',
    },
})

export default MusicPlayer