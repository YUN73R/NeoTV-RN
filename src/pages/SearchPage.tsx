import React, { useState, useEffect, useRef, useCallback } from 'react'
import { Platform, View, Text, StyleSheet, ScrollView, TextInput, ActivityIndicator } from 'react-native'
import { Image } from 'expo-image'
import { Search, X, Info, Frown, Clock, Clapperboard } from 'lucide-react-native'
import { useTheme, BOX_SHADOW, SECONDARY_COLOR } from '../context/ThemeContext'
import { storage } from '../utils/storage'
import { useDebounce } from '../utils/useDebounce'
import FocusableView from '../layouts/FocusableView'
import FocusRegion from '../focus/FocusRegion'
import { doubanApi } from '../utils/api'
import { PLACEHOLDER_IMAGE } from '../config/config'

interface SearchPageProps {
    onBack: () => void
    onNavigate: (route: string, params?: any) => void
}

/** 豆瓣 subject_suggest 返回项 */
interface SuggestItem {
    id: string
    title: string
    sub_title?: string
    year?: string
    img?: string
    type?: string
}

const HISTORY_KEY = 'aifreetvapp_search_history'
const HISTORY_MAX = 8

const SearchPage: React.FC<SearchPageProps> = ({ onBack, onNavigate }) => {
    const isTV = Platform.isTV || Platform.OS === 'ios' || Platform.OS === 'android'
    const { theme } = useTheme()

    const [searchText, setSearchText] = useState('')
    const [results, setResults] = useState<SuggestItem[]>([])
    const [loading, setLoading] = useState(false)
    const [history, setHistory] = useState<string[]>([])
    /** 已实际发起过搜索的关键词，用来区分"还没搜"和"搜了没结果" */
    const [searchedFor, setSearchedFor] = useState('')

    useEffect(() => {
        storage.getItem(HISTORY_KEY).then((raw) => {
            if (!raw) return
            try {
                const parsed = JSON.parse(raw)
                if (Array.isArray(parsed)) {
                    setHistory(parsed.filter((k: any) => typeof k === 'string' && k))
                }
            } catch {}
        })
    }, [])

    const pushHistory = useCallback((keyword: string) => {
        setHistory((prev) => {
            const next = [keyword, ...prev.filter((k) => k !== keyword)].slice(0, HISTORY_MAX)
            storage.setItem(HISTORY_KEY, JSON.stringify(next))
            return next
        })
    }, [])

    const clearHistory = useCallback(() => {
        setHistory([])
        storage.removeItem(HISTORY_KEY)
    }, [])

    const runSearch = useCallback(async (keyword: string) => {
        const q = keyword.trim()
        if (!q) {
            setResults([])
            setSearchedFor('')
            return
        }
        setLoading(true)
        try {
            const res = await doubanApi.searchMovie(q)
            const list: SuggestItem[] = Array.isArray(res.data) ? res.data : []
            setResults(list)
            setSearchedFor(q)
            if (list.length > 0) pushHistory(q)
        } catch (e) {
            console.log('searchMovie error:', e)
            setResults([])
            setSearchedFor(q)
        } finally {
            setLoading(false)
        }
    }, [pushHistory])

    const debouncedSearch = useDebounce(runSearch, 350)

    useEffect(() => {
        debouncedSearch(searchText)
    }, [searchText, debouncedSearch])

    const trimmed = searchText.trim()
    const cardBasis = isTV ? 150 : 240

    return (
        <View style={[styles.container, { backgroundColor: theme.background }]}>
            {/* 左栏：输入 + 历史 + 提示 */}
            <View style={[styles.sidebar, { backgroundColor: theme.backgroundSecondary, borderRightColor: theme.borderLight }]}>
                <Text style={[styles.sidebarTitle, { color: theme.text }]}>搜索影视</Text>

                <FocusableView
                    style={[styles.inputShell, { backgroundColor: theme.card, borderColor: theme.border }]}
                    focusBorderRadius={10}
                    focusId="input"
                >
                    <Search size={16} color={theme.textTertiary} />
                    <TextInput
                        keyboardType="default"
                        inputMode="text"
                        autoFocus
                        focusable={false}
                        style={[styles.input, { color: theme.text }]}
                        placeholder="按片名搜索"
                        placeholderTextColor={theme.textTertiary}
                        value={searchText}
                        onChangeText={setSearchText}
                    />
                </FocusableView>

                {trimmed.length > 0 && (
                    <FocusableView
                        style={styles.clearRow}
                        onPress={() => setSearchText('')}
                        focusBorderRadius={6}
                        focusId="clear-input"
                    >
                        <X size={12} color={theme.textTertiary} />
                        <Text style={[styles.clearText, { color: theme.textTertiary }]}>清除输入</Text>
                    </FocusableView>
                )}

                {history.length > 0 && (
                    <View style={styles.historyBlock}>
                        <View style={styles.historyHead}>
                            <Clock size={13} color={theme.textSecondary} />
                            <Text style={[styles.blockLabel, { color: theme.textSecondary }]}>最近搜索</Text>
                            <FocusableView
                                onPress={clearHistory}
                                style={styles.historyClear}
                                focusBorderRadius={4}
                                focusId="clear-history"
                            >
                                <Text style={[styles.historyClearText, { color: theme.textTertiary }]}>清空</Text>
                            </FocusableView>
                        </View>
                        <FocusRegion id="history" autoFocus style={styles.chipWrap}>
                            {history.map((kw) => (
                                <FocusableView
                                    key={kw}
                                    focusId={kw}
                                    style={[styles.chip, { backgroundColor: theme.accentLight, borderColor: theme.border }]}
                                    focusBorderColor={SECONDARY_COLOR}
                                    focusBorderRadius={14}
                                    onPress={() => setSearchText(kw)}
                                >
                                    <Text style={[styles.chipText, { color: theme.text }]} numberOfLines={1}>{kw}</Text>
                                </FocusableView>
                            ))}
                        </FocusRegion>
                    </View>
                )}

                <View style={styles.sidebarFoot}>
                    <View style={[styles.hintCard, { backgroundColor: theme.accentLight }]}>
                        <Info size={13} color={theme.accent} />
                        <Text style={[styles.hintText, { color: theme.textSecondary }]}>
                            多数电视自带输入法不支持拼音。可以用手机的「投屏 / 远程输入」功能代替遥控器打字。
                        </Text>
                    </View>
                </View>
            </View>

            {/* 右栏：结果 */}
            <View style={styles.main}>
                <View style={styles.mainHead}>
                    <Text style={[styles.mainTitle, { color: searchedFor && !loading ? theme.text : theme.textSecondary }]} numberOfLines={1}>
                        {loading ? '正在搜索…' : searchedFor || '搜索结果'}
                    </Text>
                    {!!searchedFor && !loading && (
                        <View style={[styles.countPill, { backgroundColor: theme.accentLight }]}>
                            <Text style={[styles.countText, { color: theme.accent }]}>{results.length} 个结果</Text>
                        </View>
                    )}
                </View>

                <ScrollView
                    style={styles.scroll}
                    contentContainerStyle={styles.scrollInner}
                    showsVerticalScrollIndicator={false}
                >
                    {loading ? (
                        <View style={styles.stateWrap}>
                            <ActivityIndicator size="large" color={theme.accent} />
                            <Text style={[styles.stateText, { color: theme.textSecondary }]}>正在搜索「{trimmed}」…</Text>
                        </View>
                    ) : !trimmed ? (
                        <View style={styles.stateWrap}>
                            <View style={[styles.stateIcon, { backgroundColor: theme.accentLight }]}>
                                <Clapperboard size={30} color={theme.accent} />
                            </View>
                            <Text style={[styles.stateTitle, { color: theme.text }]}>输入片名开始搜索</Text>
                            <Text style={[styles.stateText, { color: theme.textTertiary }]}>电影 · 剧集 · 综艺 · 动画</Text>
                        </View>
                    ) : results.length === 0 ? (
                        <View style={styles.stateWrap}>
                            <View style={[styles.stateIcon, { backgroundColor: theme.borderLight }]}>
                                <Frown size={30} color={theme.textSecondary} />
                            </View>
                            <Text style={[styles.stateTitle, { color: theme.text }]} numberOfLines={1}>
                                没有找到「{searchedFor || trimmed}」
                            </Text>
                            <Text style={[styles.stateText, { color: theme.textTertiary }]}>换个更短的关键词试试</Text>
                        </View>
                    ) : (
                        <FocusRegion id="results" autoFocus style={styles.grid}>
                            {results.map((item, index) => {
                                const alias = item.sub_title && item.sub_title !== item.title ? item.sub_title : ''
                                return (
                                    <FocusableView
                                        key={`${item.id}-${index}`}
                                        focusId={item.title}
                                        style={[styles.card, { flexBasis: cardBasis }]}
                                        focusBorderRadius={8}
                                        onPress={() => item.type != 'celebrity' && onNavigate('Detail', { movie: item })}
                                    >
                                        <View style={styles.posterWrap}>
                                            <Image
                                                placeholder={{ uri: PLACEHOLDER_IMAGE }}
                                                source={{ uri: item.img || '', headers: { Referer: 'https://m.douban.com/' } }}
                                                style={styles.poster}
                                                contentFit="cover"
                                                placeholderContentFit="cover"
                                                transition={200}
                                            />
                                            {!!item.year && (
                                                <View style={[styles.yearBadge, { backgroundColor: theme.secondary }]}>
                                                    <Text style={styles.yearText}>{item.year}</Text>
                                                </View>
                                            )}
                                        </View>
                                        <View style={styles.cardMeta}>
                                            <Text style={[styles.cardTitle, { color: theme.text }]} numberOfLines={1}>{item.title}</Text>
                                            <Text style={[styles.cardAlias, { color: theme.textTertiary }]} numberOfLines={1}>{alias}</Text>
                                        </View>
                                    </FocusableView>
                                )
                            })}
                            {/* 占位块：让最后一行左对齐而不被 flex 拉伸 */}
                            {Array.from({ length: 10 }).map((_, i) => (
                                <View key={`filler-${i}`} style={{ flex: 1, height: 0, flexBasis: cardBasis }} />
                            ))}
                        </FocusRegion>
                    )}
                </ScrollView>
            </View>
        </View>
    )
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        flexDirection: 'row',
    },
    // ---------- 左栏 ----------
    sidebar: {
        width: '26%',
        minWidth: 190,
        paddingHorizontal: 14,
        paddingTop: 16,
        paddingBottom: 12,
        borderRightWidth: 1,
    },
    sidebarTitle: {
        fontSize: 16,
        fontWeight: '700',
        marginBottom: 12,
    },
    inputShell: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        height: 40,
        paddingHorizontal: 12,
        borderRadius: 10,
        borderWidth: 1,
    },
    input: {
        flex: 1,
        height: '100%',
        fontSize: 14,
        padding: 0,
        backgroundColor: 'transparent',
    },
    clearRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        alignSelf: 'flex-start',
        marginTop: 8,
        paddingHorizontal: 6,
        paddingVertical: 3,
        borderRadius: 6,
    },
    clearText: {
        fontSize: 11,
    },

    historyBlock: {
        marginTop: 18,
    },
    historyHead: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        marginBottom: 8,
    },
    blockLabel: {
        fontSize: 12,
        fontWeight: '600',
        flex: 1,
    },
    historyClear: {
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    historyClearText: {
        fontSize: 11,
    },
    chipWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    chip: {
        maxWidth: '100%',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 14,
        borderWidth: 1,
    },
    chipText: {
        fontSize: 12,
    },
    sidebarFoot: {
        flex: 1,
        justifyContent: 'flex-end',
    },
    hintCard: {
        flexDirection: 'row',
        gap: 7,
        padding: 10,
        borderRadius: 8,
    },
    hintText: {
        flex: 1,
        fontSize: 11,
        lineHeight: 17,
    },

    // ---------- 右栏 ----------
    main: {
        flex: 1,
        paddingHorizontal: 14,
        paddingTop: 16,
    },
    mainHead: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 12,
    },
    mainTitle: {
        fontSize: 16,
        fontWeight: '700',
        flexShrink: 1,
    },
    countPill: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 10,
        flexShrink: 0,
    },
    countText: {
        fontSize: 11,
        fontWeight: '600',
    },
    scroll: {
        flex: 1,
    },
    scrollInner: {
        paddingBottom: 20,
    },
    stateWrap: {
        paddingVertical: 70,
        alignItems: 'center',
        gap: 8,
    },
    stateIcon: {
        width: 64,
        height: 64,
        borderRadius: 32,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 6,
    },
    stateTitle: {
        fontSize: 15,
        fontWeight: '600',
    },
    stateText: {
        fontSize: 12,
    },

    // ---------- 结果卡片 ----------
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    card: {
        flex: 1,
        borderRadius: 8,
        backgroundColor: 'transparent',
        boxShadow: BOX_SHADOW,
    },
    posterWrap: {
        position: 'relative',
        width: '100%',
        aspectRatio: 12 / 16,
        borderRadius: 8,
        overflow: 'hidden',
    },
    poster: {
        width: '100%',
        height: '100%',
    },
    yearBadge: {
        position: 'absolute',
        top: 0,
        right: 0,
        paddingHorizontal: 6,
        paddingVertical: 3,
        borderBottomLeftRadius: 8,
    },
    yearText: {
        color: '#ffffff',
        fontSize: 10,
        fontWeight: '600',
    },
    cardMeta: {
        paddingTop: 6,
        paddingHorizontal: 2,
        gap: 2,
    },
    cardTitle: {
        fontSize: 12,
        lineHeight: 16,
    },
    cardAlias: {
        fontSize: 10,
        lineHeight: 14,
    },
})

export default SearchPage
