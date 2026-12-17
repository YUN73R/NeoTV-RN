import React, { useState, useEffect, useRef } from 'react'
import { View, Text, StyleSheet, ActivityIndicator, Platform } from 'react-native'
import { Image } from 'expo-image'
import { useVideoPlayer, VideoView } from 'expo-video'
import { Frown } from 'lucide-react-native'
import { qqMusicApi } from '../utils/api'
import { musicURL } from '../config/config'
import { useTheme, PRIMARY_COLOR_HEX, DANGER_COLOR } from '../context/ThemeContext'
import { useMusic } from '../context/MusicContext'

interface MvPlayProps {
    song: any
}

// 从歌曲数据中提取MV的vid
const getMvVid = (song: any): string | null => {
    if (!song) return null
    if (typeof song.mv === 'object' && song.mv?.vid) return song.mv.vid
    return null
}

// 从接口返回中解析MV播放URL
// 接口: gosrf.Stream.MvUrlProxy/GetMvUrls
// 结构: data.getMvUrl.data[vid].mp4[].freeflow_url[]
const parseMvUrl = (data: any, vid: string): string => {
    const mvData = data?.getMvUrl?.data
    if (!mvData) return ''

    const byVid = mvData[vid]
    if (!byVid?.mp4) return ''

    // mp4 是数组，每个对象含 freeflow_url（URL数组）
    // 取最高清晰度的可用URL（数组顺序一般从低到高，倒序取）
    if (Array.isArray(byVid.mp4)) {
        for (let i = byVid.mp4.length - 1; i >= 0; i--) {
            const item = byVid.mp4[i]
            const freeflowUrl = item?.freeflow_url
            if (Array.isArray(freeflowUrl) && freeflowUrl.length > 0) {
                // freeflow_url 最后一个是完整URL
                const url = freeflowUrl[freeflowUrl.length - 1]
                if (url && typeof url === 'string' && url.startsWith('http')) {
                    return url
                }
                // 如果只有域名，尝试拼接第一个 CDN + 最后一个 path
                if (freeflowUrl.length >= 2) {
                    const host = freeflowUrl[0]
                    const path = freeflowUrl[freeflowUrl.length - 1]
                    if (host && path && !path.startsWith('http')) {
                        const candidate = host.endsWith('/') || path.startsWith('/')
                            ? host + path
                            : host + '/' + path
                        if (candidate.startsWith('http')) return candidate
                    }
                }
            }
            if (item?.url && typeof item.url === 'string' && item.url.startsWith('http')) {
                return item.url
            }
        }
    }

    return ''
}

// 条件渲染子组件：只有拿到有效 mvUrl 后才挂载，
// 这样 useVideoPlayer 永远不会接收到空字符串
const MvVideoPlayer: React.FC<{ url: string }> = ({ url }) => {
    const player = useVideoPlayer(url, (p) => {
        p.loop = false
        p.play()
    }, {
        seekBackwardIncrement: 15,
        seekForwardIncrement: 15,
    })

    useEffect(() => {
        if (player && url) player.play()
    }, [url])

    return (
        <VideoView
            style={styles.video}
            player={player}
            fullscreenOptions={{ enable: true, orientation: 'landscape' }}
            nativeControls={true}
            contentFit="contain"
        />
    )
}

const MvPlay: React.FC<MvPlayProps> = ({ song }) => {
    const { theme } = useTheme()
    const { state, play, setMvMode } = useMusic()
    const [mvUrl, setMvUrl] = useState<string>('')
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string>('')
    // 记录进入MV前的播放状态，退出时恢复
    const wasPlayingRef = useRef(false)

    const vid = getMvVid(song)
    const coverUrl = song?.albumMid
        ? `${musicURL.pic}T002R300x300M000${song.albumMid}_1.jpg`
        : ''

    // 进入MV：记录播放状态；退出MV：恢复播放器显示 + 恢复播放
    useEffect(() => {
        wasPlayingRef.current = state.isPlaying
        return () => {
            setMvMode(false)
            if (wasPlayingRef.current) play()
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    useEffect(() => {
        if (!vid) {
            setError('该歌曲没有MV')
            setLoading(false)
            return
        }
        fetchMvUrl()
    }, [vid])

    const fetchMvUrl = async () => {
        try {
            setLoading(true)
            setError('')
            setMvUrl('')
            const res = await qqMusicApi.getMvUrl(vid!)
            const rawData = JSON.stringify(res.data?.getMvUrl?.data)
            console.log('getMvUrl res:', rawData?.substring(0, 1200))
            const url = parseMvUrl(res.data, vid!)
            console.log('parseMvUrl result:', url)
            if (url) {
                setMvUrl(url)
            } else {
                setError('无法获取MV播放地址')
            }
        } catch (e) {
            console.error('fetchMvUrl error:', e)
            setError('加载MV失败')
        } finally {
            setLoading(false)
        }
    }

    const showVideo = !loading && !error && mvUrl

    return (
        <View style={styles.container}>
            {/* 视频播放区域（铺满全屏） */}
            <View style={styles.videoArea}>
                {loading ? (
                    <View style={styles.centerContent}>
                        {coverUrl ? (
                            <Image
                                style={styles.coverBg}
                                source={{ uri: coverUrl }}
                                contentFit="cover"
                                placeholderContentFit="cover"
                                blurRadius={30}
                            />
                        ) : null}
                        <View style={styles.loadingOverlay}>
                            <ActivityIndicator size="large" color={PRIMARY_COLOR_HEX} />
                            <Text style={styles.loadingText}>正在加载MV...</Text>
                        </View>
                    </View>
                ) : error ? (
                    <View style={styles.centerContent}>
                        {coverUrl ? (
                            <Image
                                style={styles.coverBg}
                                source={{ uri: coverUrl }}
                                contentFit="cover"
                                placeholderContentFit="cover"
                                blurRadius={30}
                            />
                        ) : null}
                        <View style={styles.loadingOverlay}>
                            <Frown size={40} color={DANGER_COLOR} />
                            <Text style={[styles.errorText, { color: DANGER_COLOR }]}>{error}</Text>
                        </View>
                    </View>
                ) : showVideo ? (
                    <MvVideoPlayer url={mvUrl} />
                ) : null}
            </View>

            {/* 顶部信息栏（浮在视频上方） */}
            <View style={styles.topBar}>
                <View style={styles.topBarMask} />
                <View style={styles.titleInfo}>
                    <Text style={[styles.mvTitle, { color: '#fff' }]} numberOfLines={1}>
                        {song?.title || 'MV'}
                    </Text>
                    {song?.singerName ? (
                        <Text style={[styles.mvArtist, { color: 'rgba(255,255,255,0.7)' }]} numberOfLines={1}>
                            {'  -  '}{song.singerName}
                        </Text>
                    ) : null}
                </View>
            </View>
        </View>
    )
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#000',
    },
    videoArea: {
        // 铺满整个 container（视频全屏）
        ...StyleSheet.absoluteFill,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#000',
    },
    video: {
        width: '100%',
        height: '100%',
    },
    // 顶部标题栏：绝对定位，浮在视频上方
    topBar: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 12,
        paddingTop: Platform.OS === 'ios' ? 40 : 12,
        paddingBottom: 20,
        zIndex: 10,
    },
    // 顶部渐变色遮罩：在亮色画面上也能看清标题
    topBarMask: {
        ...StyleSheet.absoluteFill,
        backgroundColor: 'rgba(0,0,0,0.55)',
    },
    titleInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        maxWidth: '90%',
        zIndex: 1,
    },
    mvTitle: {
        fontSize: 16,
        fontWeight: '600',
    },
    mvArtist: {
        fontSize: 12,
    },
    centerContent: {
        flex: 1,
        width: '100%',
        height: '100%',
        justifyContent: 'center',
        alignItems: 'center',
    },
    coverBg: {
        position: 'absolute',
        width: '100%',
        height: '100%',
        opacity: 0.4,
    },
    loadingOverlay: {
        justifyContent: 'center',
        alignItems: 'center',
        gap: 12,
    },
    loadingText: {
        color: '#fff',
        fontSize: 14,
    },
    errorText: {
        fontSize: 16,
    },
})

export default MvPlay
