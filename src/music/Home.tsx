import React, { useState, useEffect, useCallback } from 'react'
import { Platform, View, Text, StyleSheet, ScrollView, ImageBackground, ActivityIndicator } from 'react-native'
import { Image } from 'expo-image'
import { Search, UserCircle } from 'lucide-react-native'
import { useNavigation } from '@react-navigation/native'
import { qqMusicApi } from '../utils/api'
import { musicURL } from '../config/config'
import { useTheme, SECONDARY_COLOR, PRIMARY_COLOR_HEX } from '../context/ThemeContext'
import { useMusic } from '../context/MusicContext'
import { useAuth } from '../context/AuthContext'
import FocusableView from '../layouts/FocusableView'
import FocusRegion from '../focus/FocusRegion'

interface MusicHomeProps {
    onBack: () => void
}

const MusicHome: React.FC<MusicHomeProps> = ({ onBack }) => {
    const { theme, themeMode } = useTheme()
    const { playSong } = useMusic()
    const { isLoggedIn, auth } = useAuth()
    const navigation = useNavigation<any>()

    const [newSong, setNewSong] = useState<any[]>([])
    const [topList, setTopList] = useState<any[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        getNewSongList()
        getRankList()
    }, [])

    const getNewSongList = useCallback(async () => {
        try {
            const res = await qqMusicApi.getRankList(27)
            const songs = res.data.req_0.data.data.song
            // 批量查询歌曲详情，补充 pay/action/file/mv 等字段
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
            setNewSong(songs)
        } catch (error) {
            console.log('getNewSongList error', error)
        } finally {
            setLoading(false)
        }
    }, [])

    const getRankList = useCallback(async () => {
        try {
            const res = await qqMusicApi.getTopList()
            const groups = res.data?.req_0?.data?.group || []
            const allTopList = groups.flatMap((g: any) => g.toplist || [])
            setTopList(allTopList)
        } catch (error) {
            console.log('getRankList error', error)
        }
    }, [])

    const onPlaySong = useCallback((song: any, songList: any[]) => {
        playSong(song, songList)
    }, [playSong])

    const onOpenRanklist = useCallback((item: any) => {
        navigation.navigate('Ranklist', { topItem: { ...item, id: item.topId } })
    }, [navigation])

    const onOpenSearch = useCallback(() => {
        navigation.navigate('Search')
    }, [navigation])

    const onOpenLogin = useCallback(() => {
        navigation.navigate('QQLogin')
    }, [navigation])

    // 格式化收听人数
    const formatListenNum = (num?: number) => {
        if (!num) return ''
        if (num >= 100000000) return `${(num / 100000000).toFixed(1)}亿`
        if (num >= 10000) return `${(num / 10000).toFixed(0)}万`
        return `${num}`
    }

    return (
        <ImageBackground
            style={styles.container}
            source={require('../assets/images/music-background.jpg')}
            resizeMode="cover"
        >
            <View style={styles.contentWrap}>
            <ScrollView showsVerticalScrollIndicator={false} style={styles.content} contentContainerStyle={{ paddingBottom: 70 }}>
            {/* 顶部栏：搜索入口 + 登录入口 */}
            <FocusRegion id="topbar" initialFocus style={styles.topBar}>
                <FocusableView
                    style={[
                        styles.searchEntry,
                        { backgroundColor: themeMode === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)' }
                    ]}
                    onPress={onOpenSearch}
                    focusBorderRadius={20}
                    focusId="search"
                >
                    <Search size={16} color={theme.textSecondary} />
                    <Text style={[styles.searchPlaceholder, { color: theme.textSecondary }]}>
                        搜索歌曲、歌手
                    </Text>
                </FocusableView>
                <FocusableView
                    style={[
                        styles.loginEntry,
                        { backgroundColor: isLoggedIn
                            ? (themeMode === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)')
                            : (themeMode === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)') },
                    ]}
                    onPress={onOpenLogin}
                    focusBorderRadius={20}
                >
                    <UserCircle size={18} color={theme.textSecondary} />
                    <Text
                        style={[styles.loginText, { color: theme.textSecondary }]}
                        numberOfLines={1}
                    >
                        {isLoggedIn ? '已登录' : '登录QQ音乐'}
                    </Text>
                </FocusableView>
            </FocusRegion>
                {loading ? (
                    <View style={styles.loadingWrap}>
                        <ActivityIndicator size="large" color={theme.accent || SECONDARY_COLOR} />
                        <Text style={[styles.loadingText, { color: theme.textSecondary }]}>加载中…</Text>
                    </View>
                ) : (
                <>
                {/* 新歌速递 */}
                <FocusRegion id="new-songs" autoFocus style={styles.section}>
                    <Text style={[styles.sectionTitle, { color: theme.white }]}>
                        新歌速递
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.songList}>
                        {newSong.slice(0, 20).map((item: any, index: number) => (
                            <View key={`${item.songId}-${index}`} style={styles.songItem}>
                                <FocusableView
                                    focusBorderRadius={10}
                                    onPress={() => onPlaySong(item, newSong)}
                                >
                                    <Image
                                        style={styles.songImage}
                                        source={{
                                            uri: `${musicURL.pic}T002R300x300M000${item.albumMid}_1.jpg`,
                                        }}
                                        contentFit="cover"
                                        placeholderContentFit="cover"
                                    />
                                    <View style={styles.songTitleRow}>
                                        <Text style={[styles.songTitle, { color: theme.white }]} numberOfLines={1}>
                                            {item.title}
                                        </Text>
                                    </View>
                                    <Text style={[styles.singerName, { color: theme.textSecondary }]} numberOfLines={1}>
                                        {item.singerName}
                                    </Text>
                                </FocusableView>
                            </View>
                        ))}
                    </ScrollView>
                </FocusRegion>

                {/* 排行榜 */}
                <FocusRegion id="ranks" autoFocus style={styles.section}>
                    <Text style={[styles.sectionTitle, { color: theme.white }]}>
                        排行榜
                    </Text>
                    <View style={styles.rankGrid}>
                        {topList.map((item: any, index: number) => (
                            <View key={`${item.topId}-${index}`} style={styles.rankItem}>
                                <FocusableView
                                    style={[styles.rankCard, { backgroundColor: theme.backgroundSecondary }]}
                                    focusBorderRadius={12}
                                    onPress={() => onOpenRanklist(item)}
                                >
                                    <View style={styles.rankCoverContainer}>
                                        <Image
                                            style={styles.rankCover}
                                            source={{ uri: item.frontPicUrl || item.mbFrontPicUrl }}
                                            contentFit="cover"
                                            placeholderContentFit="cover"
                                        />
                                    </View>
                                    <View style={styles.rankInfo}>
                                        <Text
                                            style={[styles.rankTitle, { color: theme.text }]}
                                            numberOfLines={1}
                                        >
                                            {item.title}
                                        </Text>
                                        <Text
                                            style={[styles.rankMeta, { color: theme.textSecondary }]}
                                            numberOfLines={1}
                                        >
                                            {item.updateTime ? `${item.updateTime} · ` : ''}
                                            {formatListenNum(item.listenNum)}{item.listenNum ? '播放' : ''}
                                        </Text>
                                        <View style={styles.rankSongs}>
                                            {(item.song || []).slice(0, 3).map((s: any, i: number) => (
                                                <View key={`${s.songId}-${i}`} style={styles.rankSongItem}>
                                                    <Text
                                                        style={[styles.rankSongNum, { color: theme.accent || SECONDARY_COLOR }]}
                                                    >
                                                        {i + 1}
                                                    </Text>
                                                    <Text
                                                        style={[styles.rankSongTitle, { color: theme.text }]}
                                                        numberOfLines={1}
                                                    >
                                                        {s.title}
                                                    </Text>
                                                    <Text
                                                        style={[styles.rankSongSinger, { color: theme.textSecondary }]}
                                                        numberOfLines={1}
                                                    >
                                                        - {s.singerName}
                                                    </Text>
                                                </View>
                                            ))}
                                        </View>
                                    </View>
                                </FocusableView>
                            </View>
                        ))}
                    </View>
                </FocusRegion>
                </>
                )}
            </ScrollView>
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
    content: {
        flex: 1,
        paddingTop: 6,
    },
    loadingWrap: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: 80,
        gap: 12,
    },
    loadingText: {
        fontSize: 14,
    },
    // 顶部栏
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingTop: Platform.OS === 'ios' ? 40 : 20,
        paddingBottom: 8,
        gap: 10,
    },

    searchEntry: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        height: 40,
        borderRadius: 20,
        paddingHorizontal: 14,
        gap: 8,
    },
    searchPlaceholder: {
        fontSize: 14,
    },
    loginEntry: {
        flexDirection: 'row',
        alignItems: 'center',
        height: 40,
        borderRadius: 20,
        paddingHorizontal: 12,
        gap: 6,
    },
    loginText: {
        fontSize: 13,
        fontWeight: '600',
    },
    section: {
        flexDirection: 'column',
        gap: 8,
        paddingHorizontal: 10,
        marginBottom: 16,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    songList: {
        flexDirection: 'row',
        gap: 10,
    },
    songItem: {
        width: 140,
        marginRight: 10,
    },
    songImage: {
        borderRadius: 10,
        overflow: 'hidden',
        aspectRatio: 1 / 1,
    },
    songTitle: {
        fontSize: 13,
        marginTop: 6,
        paddingHorizontal: 2,
        flexShrink: 1,
    },
    songTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 2,
        gap: 4,
    },
    singerName: {
        fontSize: 11,
        marginTop: 2,
        paddingHorizontal: 2,
    },
    rankGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    rankItem: {
        width: '48%',
        marginBottom: 4,
    },
    rankCard: {
        flexDirection: 'row',
        borderRadius: 12,
        overflow: 'hidden',
        padding: 10,
        minHeight: 130,
    },
    rankCoverContainer: {
        width: 110,
        height: 110,
        borderRadius: 8,
        overflow: 'hidden',
    },
    rankCover: {
        width: '100%',
        height: '100%',
    },
    rankInfo: {
        flex: 1,
        marginLeft: 12,
        justifyContent: 'space-between',
        paddingVertical: 2,
    },
    rankTitle: {
        fontSize: 15,
        fontWeight: 'bold',
    },
    rankMeta: {
        fontSize: 11,
        marginTop: 4,
    },
    rankSongs: {
        marginTop: 6,
        gap: 4,
    },
    rankSongItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    rankSongNum: {
        fontSize: 12,
        fontWeight: 'bold',
        minWidth: 12,
        textAlign: 'center',
    },
    rankSongTitle: {
        fontSize: 12,
        flexShrink: 1,
    },
    rankSongSinger: {
        fontSize: 11,
        flexShrink: 1,
    },
})

export default MusicHome
