import { qqMusicApi } from '../utils/api'
import { musicURL } from '../config/config'
import { LyricLine } from '../context/MusicContext'

export interface SongUrlResult {
    url: string
    isTrial: boolean  // true=仅试听片段(VIP歌曲未登录), false=完整播放
    quality: string   // 实际使用的音质前缀（如 M800、F000、RS02）
}

// 音质前缀 → 中文显示名
export const QUALITY_LABELS: Record<string, string> = {
    F000: '无损',
    AI00: 'Hi-Res',
    O801: '无损',
    M800: 'HQ',
    C600: 'HQ',
    M500: '标准',
    C400: '流畅',
    C200: '低音质',
    RS02: '试听',
}

// 按音质从高 → 低排序的优先级
const QUALITY_PRIORITY = ['AI00', 'F000', 'O801', 'M800', 'C600', 'M500', 'C400', 'C200']

/**
 * 根据歌曲 file 字段判断该歌曲支持哪些音质（按优先级降序）
 */
export function getAvailableQualities(file: any): string[] {
    if (!file) return ['M500', 'C400']
    const result: string[] = []
    if (file.size_hires) result.push('AI00')
    if (file.size_flac) result.push('F000')
    if (file.size_new && file.size_new[5]) result.push('O801')
    if (file.size_320mp3) result.push('M800')
    if (file.size_128mp3) result.push('M500')
    // AAC 兜底
    result.push('C600', 'C400', 'C200')
    return result
}

/** 参考实现 SongApi.SONG_URL_FALLBACK_DOMAIN：sip 缺失时的兜底直链域名 */
const SONG_URL_FALLBACK_DOMAIN = 'https://isure.stream.qqmusic.qq.com/'

/**
 * 组装播放直链。参考实现的顺序：
 * purl 已是绝对地址就直接用 → 否则拼 sip → 都没有就用兜底域名。
 * 原来的写法无条件 `sipList[0] + purl`，purl 是绝对地址时会拼出坏 URL。
 */
const buildSongUrl = (purl: string, ...sipCandidates: string[][]): string => {
    if (!purl) return ''
    if (/^https?:\/\//i.test(purl)) return purl
    for (const list of sipCandidates) {
        if (list && list.length > 0) return list[0] + purl
    }
    return SONG_URL_FALLBACK_DOMAIN + purl
}

/**
 * 获取歌曲播放URL
 * @param songId 歌曲id
 * @param preferredQuality 指定音质前缀（可选，未指定时按优先级尝试）
 * @param auth 登录信息（可选，未登录时 VIP 歌曲只能拿试听片段）
 * @returns { url, isTrial, quality }
 */
export async function getSongUrl(
    songId: string | number,
    preferredQuality?: string,
    auth?: { uin: string; qmKeyst: string }
): Promise<SongUrlResult> {
    try {
        console.log('getSongUrl songId', songId, 'preferredQuality', preferredQuality, 'authUin', auth?.uin || 'none')
        // 步骤1+2: 批量获取歌曲详情(songmid+media_mid) 和 CDN域名(sip)
        const guid = Math.random().toString(36).substring(2, 18) + Math.random().toString(36).substring(2, 18)
        const res = await qqMusicApi.getMusicPlay(songId, guid, auth)
        const trackInfo = res.data?.req_0?.data?.track_info
        // CdnDispatch 的 sip 降级为备选：参考实现的 sip 是直接从 vkey 响应里读的
        const dispatchSip: string[] = res.data?.req_1?.data?.sip || []
        if (!trackInfo?.mid || !trackInfo?.file?.media_mid) {
            console.warn('getSongUrl: missing songmid or media_mid', JSON.stringify(res.data)?.substring(0, 300))
            return { url: '', isTrial: false, quality: '' }
        }
        const songmid = trackInfo.mid
        const mediaMid = trackInfo.file.media_mid
        const file = trackInfo.file || {}

        // 构造待尝试的音质列表
        let prefixesToTry: string[]
        if (preferredQuality && preferredQuality !== 'auto') {
            // 指定音质优先，其他音质作为兜底
            prefixesToTry = [preferredQuality, ...getAvailableQualities(file).filter(q => q !== preferredQuality)]
        } else {
            prefixesToTry = getAvailableQualities(file)
        }

        // 依次尝试每种音质获取完整播放URL。
        // 两轮：第一轮 filename 用 songmid 拼，全失败后若 media_mid 不同再用它拼一轮
        // —— 参考实现注释指出部分 VIP 音质要用 media_mid。
        let purl = ''
        let usedQuality = ''
        let vkeySip: string[] = []
        /** 服务端最后一次拒绝的原因；purl 为空时靠它区分"没权限"和"请求构造错了" */
        let lastReject: { quality: string; useMediaMid: boolean; result?: number; subcode?: number; errtype?: string } | null = null

        const midPasses = mediaMid && mediaMid !== songmid ? [false, true] : [false]
        for (const useMediaMid of midPasses) {
            for (const prefix of prefixesToTry) {
                const vkeyRes = await qqMusicApi.getSongVkey(songmid, mediaMid, guid, prefix, auth, useMediaMid)
                const payload = vkeyRes.data?.req_0?.data
                if (payload?.sip?.length) vkeySip = payload.sip
                const info = payload?.midurlinfo?.[0]
                if (info?.purl) {
                    console.log(`getSongUrl: got purl via ${prefix}${useMediaMid ? '(media_mid)' : ''}`, songId)
                    purl = info.purl
                    usedQuality = prefix
                    break
                }
                lastReject = { quality: prefix, useMediaMid, result: info?.result, subcode: info?.subcode, errtype: info?.errtype }
            }
            if (purl) break
        }
        if (!purl && lastReject) {
            // 参考实现的错误码含义：104003 = 无权限/需要 VIP，104004 = VKey 获取失败
            const reason = lastReject.result === 104003 ? '无权限/需要VIP'
                : lastReject.result === 104004 ? 'VKey获取失败' : '未知'
            console.log(
                `getSongUrl: purl 为空 songId=${songId} loggedIn=${!!auth?.uin}` +
                ` | 最后拒绝 quality=${lastReject.quality} mediaMid=${lastReject.useMediaMid}` +
                ` result=${lastReject.result}(${reason}) subcode=${lastReject.subcode} errtype=${lastReject.errtype}`
            )
        }

        // 所有完整音质都失败时，回退到试听片段(RS02)
        let isTrial = false
        if (!purl) {
            const sizeTry = trackInfo.file?.size_try || 0
            if (sizeTry > 0) {
                console.log('getSongUrl: all full qualities empty, fallback RS02 (试听)', songId)
                const tryRes = await qqMusicApi.getSongVkey(songmid, mediaMid, guid, 'RS02', auth)
                const tryPayload = tryRes.data?.req_0?.data
                if (tryPayload?.sip?.length) vkeySip = tryPayload.sip
                purl = tryPayload?.midurlinfo?.[0]?.purl
                isTrial = true
                usedQuality = 'RS02'
            } else {
                console.log('getSongUrl: VIP歌曲无试听片段, songId=', songId)
            }
        }

        if (!purl) return { url: '', isTrial: false, quality: '' }
        return { url: buildSongUrl(purl, dispatchSip, vkeySip), isTrial, quality: usedQuality }
    } catch (e) {
        console.error('getSongUrl error:', e)
        return { url: '', isTrial: false, quality: '' }
    }
}

/**
 * 解析LRC歌词为结构化数据
 * [mm:ss.xx]歌词文本
 */
export function parseLyrics(lrcText: string): LyricLine[] {
    if (!lrcText) return []
    const lines = lrcText.split('\n')
    const result: LyricLine[] = []
    const timeRegex = /\[(\d{2}):(\d{2})(?:\.(\d{1,3}))?\]/g

    for (const line of lines) {
        const matches = [...line.matchAll(timeRegex)]
        const text = line.replace(timeRegex, '').trim()
        if (matches.length === 0 || !text) continue
        for (const match of matches) {
            const min = parseInt(match[1], 10)
            const sec = parseInt(match[2], 10)
            const ms = match[3] ? parseInt(match[3].padEnd(3, '0'), 10) : 0
            const time = min * 60 + sec + ms / 1000
            result.push({ time, text })
        }
    }
    result.sort((a, b) => a.time - b.time)
    return result
}

/**
 * 获取歌词
 * @param songId 歌曲id
 * @returns 歌词行数组
 */
export async function getLyrics(songId?: string | number): Promise<LyricLine[]> {
    try {
        if (!songId) return []
        const res = await qqMusicApi.getLyric(songId)
        let lrc = res.data?.req_0?.data?.lyric || ''
        // 新版CGI(crypt=0)返回base64编码的明文LRC
        if (lrc && !lrc.includes('[')) {
            try {
                lrc = decodeURIComponent(escape(atob(lrc)))
            } catch {
                try { lrc = atob(lrc) } catch {}
            }
        }
        // 去掉UTF-8 BOM
        lrc = lrc.replace(/^\uFEFF/, '')
        return parseLyrics(lrc)
    } catch (e) {
        console.error('getLyrics error:', e)
        return []
    }
}

/**
 * 根据当前播放进度查找歌词索引
 */
export function findLyricIndex(lyrics: LyricLine[], currentTime: number): number {
    if (lyrics.length === 0) return -1
    let index = -1
    for (let i = 0; i < lyrics.length; i++) {
        if (lyrics[i].time <= currentTime) {
            index = i
        } else {
            break
        }
    }
    return index
}

/** 秒数 → mm:ss，无效值返回空串 */
export function formatInterval(sec?: number): string {
    if (!sec || sec <= 0) return ''
    const m = Math.floor(sec / 60)
    const s = Math.floor(sec % 60)
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/**
 * QQ 音乐 songInfo → 播放器需要的歌曲结构
 * 搜索 / 专辑曲目 / 歌手热门歌曲三个接口返回的 songInfo 结构一致，共用这一个映射
 */
export function normalizeSong(raw: any) {
    const singer = raw?.singer?.[0]
    return {
        songId: raw?.id,
        mid: raw?.mid,
        title: raw?.title || raw?.name || '',
        singerName: singer?.name || (raw?.singer?.map((s: any) => s.name).join(' / ')) || '',
        singerId: singer?.id,
        singerMid: singer?.mid,
        albumMid: raw?.album?.mid,
        albumName: raw?.album?.name,
        interval: formatInterval(raw?.interval),
        pay: raw?.pay,
        action: raw?.action,
        file: raw?.file,
        mv: raw?.mv,
        media_mid: raw?.file?.media_mid,
    }
}

export type NormalizedSong = ReturnType<typeof normalizeSong>

/** 把 songList[{ songInfo }] 摊平成歌曲数组 */
const mapSongList = (songList: any[]): NormalizedSong[] =>
    (songList || []).map((it: any) => normalizeSong(it?.songInfo)).filter((s) => s.songId)

export interface AlbumInfo {
    albumMid: string
    albumName: string
    singerName: string
    singerMid?: string
    albumPic?: string
    publishDate?: string
    genre?: string
    language?: string
    company?: string
    desc?: string
    songSum?: number
}

export interface SingerInfo {
    singerMid: string
    singerName: string
    singerPic?: string
    desc?: string
    songSum?: number
}

/**
 * 获取专辑详情 + 曲目列表
 * @param albumMid 专辑 mid
 */
export async function getAlbumDetail(albumMid: string): Promise<{ info: AlbumInfo; songs: NormalizedSong[] }> {
    const res = await qqMusicApi.getAlbumDetail(albumMid)
    const basic = res.data?.req_0?.data?.basicInfo || {}
    const singerList: any[] = res.data?.req_0?.data?.singer?.singerList || []
    const songs = mapSongList(res.data?.req_1?.data?.songList)

    // 封面用接口返回的 pmid（形如 xxx_2）比直接拼 albumMid 更准
    const picMid = basic.pmid || basic.albumMid || albumMid
    const info: AlbumInfo = {
        albumMid: basic.albumMid || albumMid,
        albumName: basic.albumName || '',
        singerName: singerList.map((s) => s?.name).filter(Boolean).join(' / '),
        singerMid: singerList[0]?.mid,
        albumPic: picMid ? `${musicURL.pic}T002R300x300M000${picMid}.jpg` : '',
        publishDate: basic.publishDate || '',
        genre: basic.genre || '',
        language: basic.language || '',
        company: res.data?.req_0?.data?.company?.name || '',
        desc: (basic.desc || '').trim(),
        songSum: res.data?.req_1?.data?.totalNum ?? songs.length,
    }
    return { info, songs }
}

/**
 * 获取歌手详情 + 热门歌曲
 * @param singerMid 歌手 mid
 */
export async function getSingerDetail(singerMid: string): Promise<{ info: SingerInfo; songs: NormalizedSong[] }> {
    const res = await qqMusicApi.getSingerDetail(singerMid)
    const singer = res.data?.req_0?.data?.singer_list?.[0] || {}
    const basic = singer.basic_info || {}
    const ex = singer.ex_info || {}
    const songs = mapSongList(res.data?.req_1?.data?.songList)

    // pic 字段经常为空，退回用 singer_pmid 拼图（歌手图前缀是 T001）
    const picMid = basic.singer_pmid || basic.singer_mid || singerMid
    const info: SingerInfo = {
        singerMid: basic.singer_mid || singerMid,
        singerName: basic.name || '',
        singerPic: singer.pic?.pic || (picMid ? `${musicURL.pic}T001R300x300M000${picMid}.jpg` : ''),
        desc: (singer.wiki || ex.desc || '').trim(),
        songSum: res.data?.req_1?.data?.totalNum ?? songs.length,
    }
    return { info, songs }
}
