import React, { useState, useEffect, useRef, useCallback } from 'react'
import { View, StyleSheet, Text, ActivityIndicator, ScrollView } from 'react-native'
import { Image } from 'expo-image'
import { Star, TrendingUp } from 'lucide-react-native'
import { useTheme, BOX_SHADOW } from '../context/ThemeContext'
import { doubanApi } from '../utils/api'
import FocusableView from '../layouts/FocusableView'
import FocusRegion from '../focus/FocusRegion'
import { PLACEHOLDER_IMAGE_TV } from '../config/config'

interface BannerItem {
    id: string
    cover_url: string
    title: string
    rating?: number
    pic?: {
        normal: string
        large: string
    }
    card_subtitle?: string
    rank_value_changed?: number
    rank?: number
}

interface BannerProps {
    onItemPress: (item: BannerItem) => void
}

const Banner: React.FC<BannerProps> = ({ onItemPress }) => {
    const { theme } = useTheme()
    const [allData, setAllData] = useState<BannerItem[]>([])
    const [loading, setLoading] = useState(true)


    const fetchData = async () => {
        try {
            const response = await doubanApi.getWeeklyMovies()
            if (response.data && response.data.subject_collection_items) {
                const items = response.data.subject_collection_items.map((item: any) => ({
                    ...item,
                    id: item.id.toString(),
                    cover_url: item.pic?.normal,
                    title: item.title,
                    rating: item.rating?.value,
                }))
                setAllData(items)
            }
        } catch (error) {
            console.error('Failed to fetch banner data:', error)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchData()
    }, [])

    if (loading) {
        return (
            <View style={[styles.container, { backgroundColor: theme.background }]}>
                <View style={styles.loadingContainer}>
                    <ActivityIndicator
                        size="large"
                        color={theme.accent}
                    />
                    <Text style={[styles.loadingText, { color: theme.textSecondary }]}>
                        正在加载精彩内容...
                    </Text>
                </View>
            </View>
        )
    }

    return (
        <View style={[styles.container, { backgroundColor: theme.background }]}>
            <View style={styles.bannerTitle}>
                <TrendingUp color={theme.accent} size={18} />
                <Text style={{ color: theme.accent, fontSize: 18, lineHeight: 18, fontWeight: 'bold' }}>一周口碑电影榜</Text>
            </View>
            <ScrollView style={styles.bannerScroll} horizontal={true} showsHorizontalScrollIndicator={false}>
                <FocusRegion id="banner" autoFocus style={styles.bannerRow}>
                    {allData.map((item, index) => {
                        const safeTitle = typeof item.title === 'string' ? item.title : ''
                        const safeCover = item.pic?.normal || item.cover_url || ''
                        const safeRating = typeof item.rating === 'number' ? item.rating : null

                        return (
                            <FocusableView
                                key={item.id}
                                style={styles.bannerCard}
                                onPress={() => onItemPress(item)}
                            >
                                <Image
                                    placeholder={{
                                        uri: PLACEHOLDER_IMAGE_TV,
                                    }}
                                    source={{ uri: safeCover, headers: { Referer: 'https://m.douban.com/', } }}
                                    style={styles.bannerImage}
                                    contentFit="cover"
                                    placeholderContentFit="cover"
                                />
                                {safeRating !== null && (
                                    <View style={[styles.ratingContainer, { backgroundColor: theme.secondary }]}>
                                        <Star size={11} color="white" />
                                        <Text style={styles.ratingText}>{safeRating.toFixed(1)}</Text>
                                    </View>
                                )}
                                <View style={styles.titleContainer}>
                                    <Text style={[styles.contentTitle, { color: theme.white }]} numberOfLines={1}>
                                        {safeTitle}
                                    </Text>
                                    <View style={styles.rankLine}> 
                                        <Text style={[styles.rankText, { color: theme.textSecondary }]}>{item.rank_value_changed == 0 ? '未上榜' : item.rank_value_changed}</Text>
                                        <TrendingUp color={theme.textSecondary} size={14} />
                                        <Text style={[styles.rankText, { color: theme.textSecondary }]}>{ item.rank }</Text>
                                    </View>
                                </View>
                            </FocusableView>
                        )
                    })}
                </FocusRegion>
            </ScrollView>
        </View>
    )
}

const styles = StyleSheet.create({
    container: {
        paddingVertical: 15,
        paddingHorizontal: 15,
    },
    bannerTitle: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 10,
    },
    bannerScroll: {
        height: 120,
    },
    loadingContainer: {
        height: '100%',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 12,
    },
    loadingText: {
        fontSize: 14,
    },
    bannerRow: {
        flexDirection: 'row',
        gap: 12,
    },
    bannerCard: {
        flex: 1,
        borderRadius: 8,
        overflow: 'hidden',
        aspectRatio: 3 / 2.1,
        position: 'relative',
        boxShadow: BOX_SHADOW,
    },
    bannerImage: {
        width: '100%',
        height: '100%',
    },
    ratingContainer: {
        position: 'absolute',
        top: 0,
        right: 0,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 6,
        paddingVertical: 4,
        borderBottomLeftRadius: 8,
        gap: 2,
    },
    ratingText: {
        color: 'white',
        fontSize: 11,
        fontWeight: '500',
    },
    titleContainer: {
        flex: 1,
        position: 'absolute',
        bottom: 0,
        width: '100%',
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
        justifyContent: 'flex-end',
        paddingHorizontal: 8,
        paddingVertical: 4,
        gap: 4,
    },
    contentTitle: {
        lineHeight: 14,
        fontSize: 14,
    },
    rankLine: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    rankText: {
        color: 'white',
        fontSize: 12,
        lineHeight: 12,
    },
})

export default Banner
