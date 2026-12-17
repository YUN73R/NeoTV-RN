import React, { useState, useEffect, useCallback } from 'react'
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, ImageBackground } from 'react-native'
import { Image } from 'expo-image'
import { Play } from 'lucide-react-native'
import { qqMusicApi } from '../utils/api'
import { musicURL } from '../config/config'
import { useTheme, PRIMARY_COLOR_HEX, SECONDARY_COLOR } from '../context/ThemeContext'
import { useMusic } from '../context/MusicContext'
import FocusableView from '../layouts/FocusableView'
import FocusRegion from '../focus/FocusRegion'
import SongTags from '../components/SongTags'

interface RanklistProps {
    topItem: any
}

interface RankItem {
    title: string
    singerName: string
    singerId: number
    songId: number | string
    rank: number
    mvid: number
    rankType: number
    albumMid: string
    albumName?: string
    interval?: string
    grade?: string
    pay?: number
    action?: any
    rankValue?: string
    fileid?: number
}

const Ranklist: React.FC<RanklistProps> = ({ topItem }) => {
    const { theme, themeMode } = useTheme()
    const { playSong } = useMusic()

    const [rankList, setRankList] = useState<RankItem[]>([])
    const [rankDesc, setRankDesc] = useState({
        topId: '', intro: '', headPicUrl: '', mbFrontLogoUrl: '',
        title: '', titleDetail: '', titleShare: '', topAlbumURL: '',
        updateTime: '', updateTips: ''
    })
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        getRankList()
    }, [topItem])

    const getRankList = useCallback(async () => {
        try {
            setLoading(true)
            const res = await qqMusicApi.getRankList(topItem.id, topItem.period)
            const data = res.data.req_0.data.data
            const songs = data.song
            const songIds = songs.map((s: any) => s.songId).filter(Boolean)
            if (songIds.length > 0) {
                try {
                    const detailRes = await qqMusicApi.getSongDetails(songIds)
                    const tracks = detailRes.data?.req_0?.data?.tracks || []
                    const detailMap = new Map<number, any>()
                    tracks.forEach((t: any) => { detailMap.set(t.id, t) })
                    songs.forEach((s: any) => {
                        const detail = detailMap.get(s.songId)
                        if (detail) {
                            s.pay = detail.pay
                            s.action = detail.action
                            s.file = detail.file
                            s.mv = detail.mv
                            s.mid = detail.mid
                            s.media_mid = detail.file?.media_mid
                            s.interval = detail.interval
                            s.albumName = detail.album?.name
                            s.albumMid = detail.album?.mid
                        }
                    })
                } catch (e) {
                    console.log('getSongDetails error', e)
                }
            }
            setRankList(songs)
            const { topId, intro, headPicUrl, mbFrontLogoUrl, title, titleDetail, titleShare, topAlbumURL, updateTime, updateTips } = data
            setRankDesc({
                topId,
                intro: (intro || '').replace(/<br\s*\/?>/gi, '\n'),
                headPicUrl, mbFrontLogoUrl, title, titleDetail, titleShare, topAlbumURL, updateTime, updateTips
            })
        } catch (error) {
            console.log('error', error)
        } finally {
            setLoading(false)
        }
    }, [topItem])

    const onPlaySong = useCallback((song: any, playList: any[]) => {
        playSong(song, playList)
    }, [playSong])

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
            ) : (
                <ScrollView style={{ marginVertical: 10 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 70 }}>
                    <FocusRegion id="intro" initialFocus style={styles.intro}>
                        <View style={styles.introCover}>
                            <Image
                                style={styles.introImage}
                                source={{ uri: rankDesc.headPicUrl }}
                                contentFit="cover"
                                placeholderContentFit="cover"
                            />
                        </View>
                        <View style={styles.introInfo}>
                            <Text style={[styles.introTitle, { color: theme.text }]} numberOfLines={1}>
                                {rankDesc.title}
                            </Text>
                            <Text style={[styles.updateTime, { color: theme.textSecondary }]}>
                                {rankDesc.updateTime}更 · {rankDesc.updateTips}
                            </Text>
                            <Text style={[styles.titleShare, { color: theme.textSecondary }]} numberOfLines={1}>
                                {rankDesc.titleShare}，前100首
                            </Text>
                            <FocusableView
                                style={[styles.playAllBtn, { backgroundColor: PRIMARY_COLOR_HEX }]}
                                focusBorderColor={SECONDARY_COLOR}
                                focusId="play-all"
                                onPress={() => rankList.length > 0 && onPlaySong(rankList[0], rankList)}
                            >
                                <Play size={14} color="white" fill="white" />
                                <Text style={styles.playAllBtnText}>播放全部</Text>
                            </FocusableView>
                        </View>
                    </FocusRegion>

                    <FocusRegion id="songs" autoFocus style={styles.rankList}>
                        {rankList.map((item: RankItem, index: number) => {
                            const coverUrl = `${musicURL.pic}T002R300x300M000${item.albumMid}_1.jpg`
                            const rankNum = String(index + 1).padStart(2, '0')
                            const isTop3 = index < 3

                            return (
                                <FocusableView
                                    key={`${item.songId}-${index}`}
                                    style={[
                                        styles.rankItem,
                                        {
                                            backgroundColor: themeMode === 'dark'
                                                ? 'rgba(255,255,255,0.06)'
                                                : 'rgba(0,0,0,0.04)'
                                        }
                                    ]}
                                    onPress={() => onPlaySong(item, rankList)}
                                >
                                    <View style={styles.coverContainer}>
                                        <Image
                                            style={styles.rankImage}
                                            source={{ uri: coverUrl }}
                                            contentFit="cover"
                                            placeholderContentFit="cover"
                                            transition={200}
                                        />
                                        <View style={[
                                            styles.rankBadge,
                                            { backgroundColor: isTop3 ? PRIMARY_COLOR_HEX : 'rgba(0,0,0,0.6)' }
                                        ]}>
                                            <Text style={styles.rankNumber}>{rankNum}</Text>
                                        </View>
                                    </View>

                                    <View style={styles.songInfo}>
                                        <View style={styles.songTitleRow}>
                                            <Text
                                                style={[styles.rankTitle, { color: theme.text }]}
                                                numberOfLines={1}
                                            >
                                                {item.title}
                                            </Text>
                                            <View style={styles.tagContainer}>
                                                <SongTags song={item} />
                                            </View>
                                        </View>
                                        <View style={styles.songMetaRow}>
                                            <Text
                                                style={[styles.singerName, { color: theme.textSecondary }]}
                                                numberOfLines={1}
                                            >
                                                {item.singerName}
                                            </Text>
                                            <Text
                                                style={[styles.albumName, { color: theme.textSecondary }]}
                                                numberOfLines={1}
                                            >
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
    intro: {
        padding: 10,
        flexDirection: 'row',
        gap: 14,
    },
    introCover: {
        width: 120,
        height: 120,
        borderRadius: 10,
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
        justifyContent: 'space-between',
        gap: 6,
        paddingVertical: 4,
    },
    introTitle: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    updateTime: {
        fontSize: 12,
    },
    titleShare: {
        fontSize: 12,
    },
    playAllBtn: {
        flexDirection: 'row',
        gap: 5,
        width: 85,
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
    },
    playAllBtnText: {
        fontSize: 12,
        color: 'white',
        fontWeight: '500',
    },
    rankList: {
        paddingHorizontal: 10,
        gap: 8,
    },
    rankItem: {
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
    rankImage: {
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
    rankTitle: {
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
        gap: 10,
    },
    singerName: {
        fontSize: 12,
        flexShrink: 1,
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

export default Ranklist
