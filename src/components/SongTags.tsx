import React from 'react'
import { View, Text, StyleSheet } from 'react-native'

interface SongData {
    pay?: number | { pay_status?: number; pay_month?: number; pay_play?: number; pay_down?: number }
    action?: { pay?: number; grade?: string; msgpay?: number; icons?: number }
    grade?: string
    rankValue?: string
    mvid?: number
    mv?: number | { vid?: string; id?: number }
    file?: {
        size_128mp3?: number
        size_320mp3?: number
        size_flac?: number
        size_hires?: number
        size_try?: number
    }
}

interface SongTagsProps {
    song: SongData
    showMv?: boolean
}

/**
 * 歌曲标签组件
 * 统一展示 VIP / HQ / 无损 / Hi-Res / 精品推荐 / MV 标识
 *
 * 字段来源（CgiGetTrackInfo 返回）：
 * - pay: { pay_status, pay_month, pay_play, pay_down } 对象
 * - action.msgpay: >0 表示付费歌曲
 * - file.size_*: 各音质文件大小，>0 表示有该音质
 * - mv: { vid, id } 对象，vid 非空表示有MV
 */
const SongTags: React.FC<SongTagsProps> = ({ song, showMv = true }) => {
    const tags: React.ReactNode[] = []

    // VIP 判断：pay_play == 1
    const payObj = typeof song.pay === 'object' ? song.pay : null
    const isVip = payObj && payObj.pay_play == 1
    if (isVip) {
        tags.push(
            <View key="vip" style={[styles.tag, styles.vipTag]}>
                <Text style={styles.tagText}>VIP</Text>
            </View>
        )
    }

    // 精品推荐
    // if (song.rankValue === '1') {
    //     tags.push(
    //         <View key="recommend" style={[styles.tag, styles.recommendTag]}>
    //             <Text style={styles.tagText}>精品</Text>
    //         </View>
    //     )
    // }

    // 音质标签：根据 file.size_* 判断
    // const file = song.file
    // if (file) {
    //     if (file.size_hires && file.size_hires > 0) {
    //         tags.push(
    //             <View key="hires" style={[styles.tag, styles.hiresTag]}>
    //                 <Text style={styles.tagText}>Hi-Res</Text>
    //             </View>
    //         )
    //     } else if (file.size_320mp3 && file.size_320mp3 > 0) {
    //         tags.push(
    //             <View key="hq" style={[styles.tag, styles.hqTag]}>
    //                 <Text style={styles.tagText}>HQ</Text>
    //             </View>
    //         )
    //     }
    // }

    // MV 判断：mv.vid 非空 或 mvid > 0
    // const hasMv = (typeof song.mv === 'object' && song.mv?.vid) || (typeof song.mv === 'number' && song.mv > 0) || (song.mvid && song.mvid > 0)
    // if (showMv && hasMv) {
    //     tags.push(
    //         <View key="mv" style={[styles.tag, styles.mvTag]}>
    //             <Text style={styles.tagText}>MV</Text>
    //         </View>
    //     )
    // }

    if (tags.length === 0) return null

    return <View style={styles.container}>{tags}</View>
}

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
    },
    tag: {
        paddingHorizontal: 4,
        paddingVertical: 1,
        borderRadius: 2,
        justifyContent: 'center',
        alignItems: 'center',
    },
    tagText: {
        fontSize: 9,
        fontWeight: '600',
        color: 'white',
    },
    vipTag: {
        backgroundColor: '#F5A623',
    },
    recommendTag: {
        backgroundColor: '#E94E77',
    },
    hqTag: {
        backgroundColor: '#2BC0E4',
    },
    hiresTag: {
        backgroundColor: '#1ABC9C',
    },
    mvTag: {
        backgroundColor: '#FF4757',
    },
})

export default SongTags
