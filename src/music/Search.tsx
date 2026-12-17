import React, { useState, useCallback, useRef, useEffect } from 'react'
import {
    View, Text, StyleSheet, ScrollView, ActivityIndicator,
    TextInput, Platform, ImageBackground, Keyboard
} from 'react-native'
import { Image } from 'expo-image'
import { Search, X, Music2 } from 'lucide-react-native'
import { qqMusicApi } from '../utils/api'
import { normalizeSong, formatInterval } from '../services/musicService'
import { useDebounce } from '../utils/useDebounce'
import { musicURL } from '../config/config'
import { useTheme, PRIMARY_COLOR_HEX, SECONDARY_COLOR } from '../context/ThemeContext'
import { useMusic } from '../context/MusicContext'
import FocusableView from '../layouts/FocusableView'
import FocusRegion from '../focus/FocusRegion'
import SongTags from '../components/SongTags'

interface MusicSearchProps {
    onBack: () => void
}

const MusicSearch: React.FC<MusicSearchProps> = ({ onBack }) => {
    const { theme, themeMode } = useTheme()
    const { playSong } = useMusic()

    const [keyword, setKeyword] = useState('')
    const [results, setResults] = useState<any[]>([])
    const [loading, setLoading] = useState(false)
    const [hasSearched, setHasSearched] = useState(false)
    const inputRef = useRef<TextInput>(null)

    // 进入页面自动聚焦输入框（TV 端：系统返回键会先关闭键盘，不需要在 App 层处理二次返回）
    useEffect(() => {
        const timer = setTimeout(() => inputRef.current?.focus(), 300)
        return () => clearTimeout(timer)
    }, [])

    const doSearch = useCallback(async (kw: string) => {
        const query = (kw || '').trim()
        if (!query) {
            // 输入被清空：回到初始态，不要留着上一次的结果
            setResults([])
            setHasSearched(false)
            return
        }
        try {
            setLoading(true)
            setHasSearched(true)
            setResults([])
            const res = await qqMusicApi.searchSongs(query, 1, 30)
            // PC 接口返回结构: res.data.req_0.data.body.song.list
            const list: any[] = res.data?.req_0?.data?.body?.song?.list || []
            const normalized = list.map(normalizeSong)

            // 批量补充详情（pay/action/file/mv 等）
            const songIds = normalized.map(s => s.songId).filter(Boolean)
            if (songIds.length > 0) {
                try {
                    const detailRes = await qqMusicApi.getSongDetails(songIds as (number | string)[])
                    const tracks = detailRes.data?.req_0?.data?.tracks || []
                    const detailMap = new Map<number, any>()
                    tracks.forEach((t: any) => { detailMap.set(t.id, t) })
                    normalized.forEach((s: any) => {
                        const detail = detailMap.get(s.songId)
                        if (detail) {
                            s.pay = detail.pay
                            s.action = detail.action
                            s.file = detail.file
                            s.mv = detail.mv
                            s.mid = detail.mid
                            s.media_mid = detail.file?.media_mid
                            s.interval = detail.interval ? formatInterval(detail.interval) : s.interval
                            s.albumName = detail.album?.name || s.albumName
                            s.albumMid = detail.album?.mid || s.albumMid
                        }
                    })
                } catch (e) {
                    console.log('search getSongDetails error', e)
                }
            }
            setResults(normalized)
        } catch (e) {
            console.log('searchSongs error', e)
        } finally {
            setLoading(false)
        }
    }, [])

    // 输入即搜。350ms 防抖 —— 每次搜索会打两个请求（searchSongs + getSongDetails），
    // 不防抖的话逐字输入会瞬间堆出十几个请求，而且返回顺序不保证。
    const debouncedSearch = useDebounce(doSearch, 350)

    useEffect(() => {
        debouncedSearch(keyword)
    }, [keyword, debouncedSearch])

    const onPlaySong = useCallback((song: any) => {
        playSong(song, results)
    }, [playSong, results])

    const onClearKeyword = () => {
        setKeyword('')
        setResults([])
        setHasSearched(false)
        inputRef.current?.focus()
    }

    return (
        <ImageBackground
            style={styles.container}
            source={require('../assets/images/music-background.jpg')}
            resizeMode="cover"
        >
            <View style={styles.contentWrap}>
                {/* 顶部搜索栏 */}
                <View style={[
                    styles.searchBar,
                    { backgroundColor: themeMode === 'dark' ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.65)' }
                ]}>
                    <View style={[
                        styles.inputWrap,
                        {
                            backgroundColor: themeMode === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.04)',
                        }
                    ]}>
                        <Search size={16} color={theme.textSecondary} />
                        <TextInput
                            ref={inputRef}
                            style={[styles.input, { color: theme.text }]}
                            value={keyword}
                            onChangeText={setKeyword}
                            placeholder="搜索歌曲、歌手"
                            placeholderTextColor={theme.textSecondary}
                            returnKeyType="search"
                            onSubmitEditing={() => Keyboard.dismiss()}
                            maxLength={40}
                        />
                        {keyword.length > 0 && (
                            <FocusableView
                                style={styles.clearBtn}
                                onPress={onClearKeyword}
                                focusBorderRadius={10}
                            >
                                <X size={14} color={theme.textSecondary} />
                            </FocusableView>
                        )}
                    </View>

                </View>

                {/* 内容区域 */}
                {loading ? (
                    <View style={styles.stateWrap}>
                        <ActivityIndicator size="large" color={PRIMARY_COLOR_HEX} />
                        <Text style={[styles.stateText, { color: theme.textSecondary }]}>搜索中...</Text>
                    </View>
                ) : !hasSearched ? (
                    <View style={styles.stateWrap}>
                        <Music2 size={48} color={theme.textSecondary} />
                        <Text style={[styles.stateText, { color: theme.textSecondary }]}>
                            输入歌曲名或歌手名开始搜索
                        </Text>
                    </View>
                ) : results.length === 0 ? (
                    <View style={styles.stateWrap}>
                        <Text style={[styles.stateText, { color: theme.textSecondary }]}>
                            没有找到相关结果
                        </Text>
                    </View>
                ) : (
                    <ScrollView
                        style={styles.resultScroll}
                        contentContainerStyle={{ paddingBottom: 70 }}
                        showsVerticalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                    >
                        <Text style={[styles.resultCount, { color: theme.textSecondary }]}>
                            共找到 {results.length} 首相关歌曲
                        </Text>
                        <FocusRegion id="results" autoFocus style={styles.resultList}>
                            {results.map((item: any, index: number) => {
                                const coverUrl = item.albumMid
                                    ? `${musicURL.pic}T002R300x300M000${item.albumMid}_1.jpg`
                                    : ''
                                const num = String(index + 1).padStart(2, '0')
                                return (
                                    <FocusableView
                                        key={`${item.songId}-${index}`}
                                        style={[
                                            styles.resultItem,
                                            {
                                                backgroundColor: themeMode === 'dark'
                                                    ? 'rgba(255,255,255,0.06)'
                                                    : 'rgba(0,0,0,0.04)'
                                            }
                                        ]}
                                        onPress={() => onPlaySong(item)}
                                        focusBorderRadius={10}
                                    >
                                        <View style={styles.coverContainer}>
                                            {coverUrl ? (
                                                <Image
                                                    style={styles.cover}
                                                    source={{ uri: coverUrl }}
                                                    contentFit="cover"
                                                    placeholderContentFit="cover"
                                                    transition={200}
                                                />
                                            ) : (
                                                <View style={[styles.cover, { backgroundColor: theme.backgroundSecondary, alignItems: 'center', justifyContent: 'center' }]}>
                                                    <Music2 size={22} color={theme.textSecondary} />
                                                </View>
                                            )}
                                            <View style={styles.numBadge}>
                                                <Text style={styles.numText}>{num}</Text>
                                            </View>
                                        </View>

                                        <View style={styles.songInfo}>
                                            <View style={styles.titleRow}>
                                                <Text style={[styles.songTitle, { color: theme.text }]} numberOfLines={1}>
                                                    {item.title}
                                                </Text>
                                                <View style={styles.tagContainer}>
                                                    <SongTags song={item} />
                                                </View>
                                            </View>
                                            <View style={styles.metaRow}>
                                                <Text style={[styles.singer, { color: theme.textSecondary }]} numberOfLines={1}>
                                                    {item.singerName}
                                                </Text>
                                                {item.albumName ? (
                                                    <>
                                                        <Text style={[styles.dot, { color: theme.textSecondary }]}>·</Text>
                                                        <Text style={[styles.album, { color: theme.textSecondary }]} numberOfLines={1}>
                                                            {item.albumName}
                                                        </Text>
                                                    </>
                                                ) : null}
                                            </View>
                                        </View>

                                        {item.interval ? (
                                            <View style={styles.durationContainer}>
                                                <Text style={[styles.duration, { color: theme.textSecondary }]}>
                                                    {item.interval}
                                                </Text>
                                            </View>
                                        ) : null}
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
    // 顶部搜索栏
    searchBar: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingTop: Platform.OS === 'ios' ? 40 : 10,
        paddingBottom: 10,
        gap: 8,
    },
    inputWrap: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        height: 38,
        borderRadius: 19,
        paddingHorizontal: 12,
        gap: 8,
    },
    input: {
        flex: 1,
        fontSize: 14,
        padding: 0,
        height: '100%',
    },
    clearBtn: {
        width: 20,
        height: 20,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    searchBtn: {
        height: 38,
        paddingHorizontal: 18,
        borderRadius: 19,
        justifyContent: 'center',
        alignItems: 'center',
    },
    searchBtnText: {
        color: 'white',
        fontSize: 14,
        fontWeight: '600',
    },
    // 状态展示
    stateWrap: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        gap: 14,
    },
    stateText: {
        fontSize: 14,
    },
    // 搜索结果
    resultScroll: {
        flex: 1,
    },
    resultCount: {
        fontSize: 12,
        paddingHorizontal: 14,
        paddingTop: 10,
        paddingBottom: 6,
    },
    resultList: {
        paddingHorizontal: 10,
        gap: 8,
    },
    resultItem: {
        flexDirection: 'row',
        alignItems: 'center',
        height: 80,
        paddingHorizontal: 12,
        borderRadius: 10,
        overflow: 'hidden',
    },
    coverContainer: {
        width: 60,
        height: 60,
        borderRadius: 8,
        overflow: 'hidden',
        position: 'relative',
    },
    cover: {
        width: '100%',
        height: '100%',
    },
    numBadge: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        width: 22,
        height: 16,
        borderTopRightRadius: 8,
        backgroundColor: 'rgba(0,0,0,0.6)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    numText: {
        color: 'white',
        fontSize: 10,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
    },
    songInfo: {
        flex: 1,
        marginLeft: 12,
        justifyContent: 'center',
        gap: 6,
    },
    titleRow: {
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
    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    singer: {
        fontSize: 12,
        flexShrink: 1,
    },
    dot: {
        fontSize: 12,
    },
    album: {
        fontSize: 12,
        flexShrink: 1,
    },
    durationContainer: {
        paddingLeft: 10,
        justifyContent: 'center',
        alignItems: 'flex-end',
    },
    duration: {
        fontSize: 12,
        fontVariant: ['tabular-nums'],
    },
})

export default MusicSearch
