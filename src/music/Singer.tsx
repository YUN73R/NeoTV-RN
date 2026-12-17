import React, { useState, useEffect, useCallback } from 'react'
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, ImageBackground } from 'react-native'
import { Image } from 'expo-image'
import { useNavigation } from '@react-navigation/native'
import { Play, ChevronLeft } from 'lucide-react-native'
import { getSingerDetail, SingerInfo } from '../services/musicService'
import { musicURL } from '../config/config'
import { useTheme, PRIMARY_COLOR_HEX, SECONDARY_COLOR } from '../context/ThemeContext'
import { useMusic } from '../context/MusicContext'
import FocusableView from '../layouts/FocusableView'
import FocusRegion from '../focus/FocusRegion'
import SongTags from '../components/SongTags'

interface SingerDetailProps {
    singerMid: string
    singerName?: string
}

const SingerDetail: React.FC<SingerDetailProps> = ({ singerMid, singerName }) => {
    const { theme, themeMode } = useTheme()
    const { playSong, state: musicState } = useMusic()
    const navigation = useNavigation<any>()

    const [info, setInfo] = useState<SingerInfo | null>(null)
    const [songs, setSongs] = useState<any[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [descExpanded, setDescExpanded] = useState(false)

    const load = useCallback(async () => {
        if (!singerMid) return
        try {
            setLoading(true)
            setError('')
            const { info: i, songs: s } = await getSingerDetail(singerMid)
            setInfo(i)
            setSongs(s)
        } catch (e: any) {
            console.warn('SingerDetail load error:', e)
            setError('歌手信息加载失败，请稍后重试')
        } finally {
            setLoading(false)
        }
    }, [singerMid])

    useEffect(() => { load() }, [load])

    const onPlaySong = useCallback((song: any, list: any[]) => {
        playSong(song, list)
    }, [playSong])

    const coverUrl = info?.singerPic || (singerMid ? `https://y.gtimg.cn/music/photo_new/T001R300x300M000${singerMid}.jpg` : '')
    const displayName = info?.singerName || singerName || '歌手详情'

    return (
        <ImageBackground
            style={styles.container}
            source={require('../assets/images/music-background.jpg')}
            resizeMode="cover"
        >
            <View style={styles.contentWrap}>
                {loading ? (
                    <View style={styles.loadingContainer}>
                        <ActivityIndicator size="large" color={PRIMARY_COLOR_HEX} />
                        <Text style={[styles.loadingText, { color: theme.text }]}>加载中...</Text>
                    </View>
                ) : error ? (
                    <View style={styles.loadingContainer}>
                        <Text style={[styles.loadingText, { color: theme.text }]}>{error}</Text>
                    </View>
                ) : (
                    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 70 }}>
                        {/* 顶部返回栏 */}
                        <FocusableView style={styles.backBtn} onPress={() => navigation.goBack()}>
                            <ChevronLeft size={20} color={theme.text} />
                            <Text style={[styles.backText, { color: theme.text }]}>返回</Text>
                        </FocusableView>

                        {/* 歌手信息头部 */}
                        <FocusRegion id="intro" initialFocus style={styles.intro}>
                            <View style={styles.introCover}>
                                {coverUrl ? (
                                    <Image
                                        style={styles.introImage}
                                        source={{ uri: coverUrl }}
                                        contentFit="cover"
                                        placeholderContentFit="cover"
                                    />
                                ) : null}
                            </View>
                            <View style={styles.introInfo}>
                                <Text style={[styles.introTitle, { color: theme.text }]} numberOfLines={2}>
                                    {displayName}
                                </Text>
                                {info?.songSum ? (
                                    <Text style={[styles.introMeta, { color: theme.textSecondary }]}>歌曲：{info.songSum} 首</Text>
                                ) : null}
                                {info?.desc ? (
                                    <FocusableView
                                        style={styles.descToggleBtn}
                                        onPress={() => setDescExpanded(v => !v)}
                                    >
                                        <Text
                                            style={[styles.descText, { color: theme.textSecondary }]}
                                            numberOfLines={descExpanded ? undefined : 4}
                                        >
                                            {info.desc}
                                        </Text>
                                    </FocusableView>
                                ) : null}
                                {songs.length > 0 ? (
                                    <FocusableView
                                        style={[styles.playAllBtn, { backgroundColor: PRIMARY_COLOR_HEX }]}
                                        focusBorderColor={SECONDARY_COLOR}
                                        focusId="play-hot"
                                        onPress={() => onPlaySong(songs[0], songs)}
                                    >
                                        <Play size={14} color="white" fill="white" />
                                        <Text style={styles.playAllBtnText}>播放热门</Text>
                                    </FocusableView>
                                ) : null}
                            </View>
                        </FocusRegion>

                        {/* 歌曲列表 */}
                        <FocusRegion id="songs" autoFocus style={styles.songList}>
                            <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
                                热门歌曲（{songs.length}）
                            </Text>
                            {songs.map((item: any, index: number) => {
                                const sCover = `${musicURL.pic}T002R300x300M000${item.albumMid}_1.jpg`
                                const isCurrent = musicState.currentSong?.songId === item.songId
                                return (
                                    <FocusableView
                                        key={`${item.songId}-${index}`}
                                        style={[
                                            styles.songItem,
                                            {
                                                backgroundColor: themeMode === 'dark'
                                                    ? 'rgba(255,255,255,0.06)'
                                                    : 'rgba(0,0,0,0.04)'
                                            }
                                        ]}
                                        onPress={() => onPlaySong(item, songs)}
                                    >
                                        <View style={styles.coverContainer}>
                                            <Image
                                                style={styles.songImage}
                                                source={{ uri: sCover }}
                                                contentFit="cover"
                                                placeholderContentFit="cover"
                                                transition={200}
                                            />
                                            <View style={[
                                                styles.rankBadge,
                                                { backgroundColor: index < 3 ? PRIMARY_COLOR_HEX : 'rgba(0,0,0,0.6)' }
                                            ]}>
                                                <Text style={styles.rankNumber}>{String(index + 1).padStart(2, '0')}</Text>
                                            </View>
                                        </View>

                                        <View style={styles.songInfo}>
                                            <View style={styles.songTitleRow}>
                                                <Text
                                                    style={[styles.songTitle, { color: isCurrent ? (theme.accent || SECONDARY_COLOR) : theme.text }]}
                                                    numberOfLines={1}
                                                >
                                                    {item.title}
                                                </Text>
                                                <View style={styles.tagContainer}>
                                                    <SongTags song={item} />
                                                </View>
                                            </View>
                                            <View style={styles.songMetaRow}>
                                                <Text style={[styles.albumName, { color: theme.textSecondary }]} numberOfLines={1}>
                                                    {item.albumName || ''}
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={styles.durationContainer}>
                                            <Text style={[styles.durationText, { color: theme.textSecondary }]}>
                                                {item.interval || ''}
                                            </Text>
                                        </View>
                                    </FocusableView>
                                )
                            })}
                        </FocusRegion>
                    </ScrollView>
                )}
            </View>
        </ImageBackground>
    )
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        width: '100%',
        height: '100%',
    },
    contentWrap: {
        flex: 1,
        backgroundColor: 'transparent',
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        gap: 12,
    },
    loadingText: {
        fontSize: 14,
    },
    backBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: 14,
        gap: 2,
        width: 80,
    },
    backText: {
        fontSize: 14,
    },
    intro: {
        padding: 10,
        flexDirection: 'row',
        gap: 14,
    },
    introCover: {
        width: 120,
        height: 120,
        borderRadius: 60,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 4,
    },
    introImage: {
        width: '100%',
        height: '100%',
    },
    introInfo: {
        flex: 1,
        flexDirection: 'column',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 4,
    },
    introTitle: {
        fontSize: 20,
        fontWeight: 'bold',
    },
    introMeta: {
        fontSize: 12,
    },
    descToggleBtn: {
        marginTop: 2,
    },
    descText: {
        fontSize: 12,
        lineHeight: 18,
    },
    playAllBtn: {
        flexDirection: 'row',
        gap: 5,
        width: 100,
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 4,
    },
    playAllBtnText: {
        fontSize: 12,
        color: 'white',
        fontWeight: '500',
    },
    songList: {
        paddingHorizontal: 10,
        gap: 8,
    },
    sectionTitle: {
        fontSize: 13,
        fontWeight: '600',
        paddingVertical: 6,
    },
    songItem: {
        flexDirection: 'row',
        alignItems: 'center',
        height: 92,
        paddingHorizontal: 12,
        borderRadius: 10,
        overflow: 'hidden',
    },
    coverContainer: {
        width: 68,
        height: 68,
        borderRadius: 8,
        overflow: 'hidden',
        position: 'relative',
    },
    songImage: {
        width: '100%',
        height: '100%',
    },
    rankBadge: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        width: 24,
        height: 18,
        borderTopRightRadius: 8,
        justifyContent: 'center',
        alignItems: 'center',
    },
    rankNumber: {
        color: 'white',
        fontSize: 10,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
    },
    songInfo: {
        flex: 1,
        marginLeft: 14,
        justifyContent: 'center',
        gap: 6,
    },
    songTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexShrink: 1,
    },
    songTitle: {
        fontSize: 15,
        fontWeight: '500',
        flexShrink: 1,
    },
    tagContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginLeft: 6,
        flexShrink: 0,
    },
    songMetaRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    albumName: {
        fontSize: 12,
        flexShrink: 1,
    },
    durationContainer: {
        paddingLeft: 10,
        justifyContent: 'center',
        alignItems: 'flex-end',
    },
    durationText: {
        fontSize: 12,
        fontVariant: ['tabular-nums'],
    },
})

export default SingerDetail
