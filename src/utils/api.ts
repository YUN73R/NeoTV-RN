import axios from 'axios'

const BASE_URL_WEB = 'https://videores.netlify.app/proxy/'
const BASE_URL = 'https://m.douban.com/rexxar/api/v2/'

//判断web环境还是app环境
const isWeb = window?.location?.hostname === 'localhost'
//根据环境选择baseURL
const baseURL = isWeb ? BASE_URL_WEB + BASE_URL : BASE_URL

const api = axios.create({
    baseURL: baseURL,
    timeout: 10000,
    headers: {
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0 Mobile/15E148 Safari/604.1',
        'Referer': 'https://m.douban.com/',
        'Accept': 'application/json, text/plain, */*',
    },
})
const musicApi = axios.create({
    baseURL: 'https://c.y.qq.com/',
    timeout: 10000,
    method: 'GET',
})

/**
 * 构造 comm 的登录字段。
 *
 * **凭据必须放在 JSON body 的 comm 里，不能只靠 Cookie 头。** 这是 VIP 歌曲能
 * 完整播放的关键：之前 uin/qm_keyst 只写进 Cookie 头，服务端一律返回
 * 104003(无权限) —— 等于"声明了身份但没提供凭证"。原因是 RN 安卓侧网络走
 * OkHttp，其 BridgeInterceptor 在 CookieJar 对该域有任何 cookie 时会覆盖手动
 * 设置的 Cookie 头，所以那条通道不可靠。放进 body 后立即拿到了非空 purl。
 *
 * 字段对应：musicid = QQ 号，musickey = 浏览器 y.qq.com cookie 里的 qm_keyst。
 * tmeLoginType: 1 = 微信，2 = QQ（QQLogin 页拿的是 QQ 的 qm_keyst）。
 * authst 与 musicid/musickey 是两派实现的不同命名，一起发；musicu.fcg 会忽略
 * 不认识的 comm 字段，所以没必要冒风险去掉其中一组。
 */
const buildAuthComm = (auth?: { uin: string; qmKeyst: string }): Record<string, any> => {
    if (!auth?.uin || !auth?.qmKeyst) return { uin: '0' }
    return {
        uin: auth.uin,
        authst: auth.qmKeyst,
        musicid: Number(auth.uin),
        musickey: auth.qmKeyst,
        tmeLoginType: 2,
        tmeAppID: 'qqmusic',
    }
}

api.interceptors.response.use(
    (response) => response,
    (error) => {
        console.error('API Error:', error.message)
        return Promise.reject(error)
    }
)

export const doubanApi = {
    getWeeklyMovies: (count = 10) => {
        return api.get(`subject_collection/movie_weekly_best/items?start=0&count=${count}&updated_at=&items_only=1&type_tag=&for_mobile=1`)
    },
    getTabContent: (tab: { url: string; limit: number; category: string; type: string }, start = 0) => {
        const { url, limit, category, type } = tab
        return api.get(`subject/recent_hot/${url}?start=${start}&limit=${limit}&category=${category}&type=${type}`)
    },
    getMovieDetail: (id: string) => {
        return api.get(`movie/${id}?ck=&for_mobile=1`)
    },
    getHotMovies: ({ start = 0, category }: { start: number; category: string }) => {
        return api.get(`subject/recent_hot/${category == 'program' ? 'tv' : category}?start=${start}&limit=20&category=${category == 'movie' ? '热门' : 'tv'}&type=${category == 'movie' ? '全部' : 'tv'}`)
    },
    getMovieTags: () => {
        return api.get(`tv/recommend/filter_tags?selected_category={}`)
    },
    /**
     * 
     * @param query object
     * @returns 
     */
    getMovieRecommends: (query: {
        category?: string,
        start?: number
        count?: number
        tags?: string,
        selected_categories?: string,
        sort?: string,
    }) => {
        return api.get(`${query?.category == 'program' ? 'tv' : query?.category}/recommend?refresh=0&start=${query?.start ?? 0}&count=${query?.count ?? 20}&score_range=0,10&uncollect=false&tags=${query?.tags ?? ''}${query?.sort ? `&sort=${query.sort}` : ''}&selected_categories=${query?.selected_categories ?? '{}'}`)
    },
    /**
     * 搜索电影
     * @param q 搜索关键词
     * @returns 
     */
    searchMovie: (q: string) => {
        return api.get(`j/subject_suggest?q=${q}`, {
            baseURL: 'https://movie.douban.com/',
        })
    },
}

export const qqMusicApi = {
    /**
     * 以下是音乐相关接口
     */
    getTopList: () => {
        return axios.get(`https://u.y.qq.com/cgi-bin/musicu.fcg`, {
            params: {
                format: 'json',
                data: JSON.stringify({
                    comm: {
                        ct: 24,
                        cv: 4747474,
                        platform: 'yqq.json',
                        format: 'json',
                        inCharset: 'utf-8',
                        outCharset: 'utf-8',
                        notice: 0,
                        need_new_code: 1,
                    },
                    req_0: {
                        module: 'music.musicToplist.Toplist',
                        method: 'GetAll',
                        param: {},
                    },
                }),
            },
        })
    },
    getRankList: (id: number | string, period?: string) => {
        const param: any = { topId: id, offset: 0, num: 100 }
        if (period) param.period = period
        return axios.get(`https://u.y.qq.com/cgi-bin/musicu.fcg`, {
            params: {
                format: 'json',
                data: JSON.stringify({
                    comm: {
                        ct: 24,
                        cv: 4747474,
                        platform: 'yqq.json',
                        format: 'json',
                        inCharset: 'utf-8',
                        outCharset: 'utf-8',
                        notice: 0,
                        need_new_code: 1,
                    },
                    req_0: {
                        module: 'musicToplist.ToplistInfoServer',
                        method: 'GetDetail',
                        param,
                    },
                }),
            },
        })
    },
    getSongDetails: (songIds: (number | string)[]) => {
        // 批量查询歌曲详细信息（pay/action/file/mv等）
        return axios.get(`https://u.y.qq.com/cgi-bin/musicu.fcg`, {
            params: {
                format: 'json',
                data: JSON.stringify({
                    comm: {
                        ct: 24,
                        cv: 4747474,
                        platform: 'yqq.json',
                        format: 'json',
                        inCharset: 'utf-8',
                        outCharset: 'utf-8',
                        notice: 0,
                        need_new_code: 1,
                    },
                    req_0: {
                        module: 'music.trackInfo.UniformRuleCtrl',
                        method: 'CgiGetTrackInfo',
                        param: {
                            ctx: 0,
                            client: 1,
                            ids: songIds.map(Number),
                            types: songIds.map(() => 0),
                            modify_stamp: songIds.map(() => 0),
                        },
                    },
                }),
            },
        })
    },
    getLyric: (songId: string | number) => {
        return axios.get(`https://u.y.qq.com/cgi-bin/musicu.fcg`, {
            params: {
                format: 'json',
                data: JSON.stringify({
                    comm: {
                        ct: 24,
                        cv: 4747474,
                        platform: 'yqq.json',
                        format: 'json',
                        inCharset: 'utf-8',
                        outCharset: 'utf-8',
                        notice: 0,
                        need_new_code: 1,
                    },
                    req_0: {
                        module: 'music.musichallSong.PlayLyricInfo',
                        method: 'GetPlayLyricInfo',
                        param: {
                            songId: Number(songId),
                            crypt: 0,
                            lrc_t: 0,
                            qrc: 0,
                            qrc_t: 0,
                            roma: 0,
                            roma_t: 0,
                            trans: 0,
                            trans_t: 0,
                            needSingingAnnotations: false,
                            type: 1,
                        },
                    },
                }),
            },
        })
    },
    getMusicPlay: (songid: string | number, guid: string, auth?: { uin: string; qmKeyst: string }) => {
        // 三步法获取播放URL：
        // 1. get_song_detail 拿 songmid + media_mid
        // 2. GetCdnDispatch 拿 sip (CDN域名)
        // 步骤1和2可批量请求
        // 这一步刻意保持"游客形态"（uin: 0 / uid: '0'）：实测只有第 3 步取 vkey
        // 需要凭据，把登录态带进这里并无帮助，还会改动一个本来就成功的请求。
        // auth 参数保留是为了与调用方签名一致，也方便后续排查时临时启用。
        return axios.get(`https://u.y.qq.com/cgi-bin/musicu.fcg`, {
            params: {
                format: 'json',
                data: JSON.stringify({
                    comm: {
                        ct: 24,
                        cv: 4747474,
                        platform: 'yqq.json',
                        format: 'json',
                        inCharset: 'utf-8',
                        outCharset: 'utf-8',
                        notice: 0,
                        need_new_code: 1,
                        uin: 0,
                    },
                    req_0: {
                        module: 'music.pf_song_detail_svr',
                        method: 'get_song_detail_yqq',
                        param: { song_id: Number(songid) },
                    },
                    req_1: {
                        module: 'music.audioCdnDispatch.cdnDispatch',
                        method: 'GetCdnDispatch',
                        param: {
                            guid: guid,
                            uid: '0',
                            use_new_domain: 1,
                            use_ipv6: 1,
                        },
                    },
                }),
            },
        })
    },
    getSongVkey: (
        songmid: string,
        mediaMid: string,
        guid: string,
        filePrefix: string = 'M500',
        auth?: { uin: string; qmKeyst: string },
        /** filename 用 media_mid 而不是 songmid 拼。参考实现注释指出部分 VIP 音质需要这样 */
        useMediaMid: boolean = false
    ) => {
        // 步骤3: 用 songmid + guid 获取 purl
        // 参考 Suxiaoqinx/QQMusicapi 的 SongApi.getUrls 实现：
        //   filename 格式: 前缀 + songmid + songmid + 扩展名（重复 songmid，不是 songmid+mediaMid）
        //   RS02 试听片段: RS02 + mediaMid + .mp3（不带 songmid）
        // 音质前缀与扩展名映射（来自 SongFileType 枚举）：
        //   M500 .mp3  MP3 128k   M800 .mp3  MP3 320k
        //   C600 .m4a  AAC 192k   C400 .m4a  AAC 96k   C200 .m4a  AAC 48k
        //   F000 .flac FLAC无损   O801 .ogg  OGG 640
        //   O800 .ogg  OGG 320    O600 .ogg  OGG 192   O400 .ogg  OGG 96
        const extMap: Record<string, string> = {
            M500: '.mp3', M800: '.mp3',
            C600: '.m4a', C400: '.m4a', C200: '.m4a',
            F000: '.flac', AI00: '.flac', Q000: '.flac', Q001: '.flac',
            O801: '.ogg', O800: '.ogg', O600: '.ogg', O400: '.ogg', Q003: '.ogg',
            DT03: '.mp4', D004: '.mp4', TL01: '.nac',
        }
        const ext = extMap[filePrefix] || '.mp3'
        // 参考实现 SongApi.getUrls: `${type.code}${m}${m}${type.ext}`，mid 重复两次。
        // 其注释指出"某些 VIP 音质的 mid 不是 songmid 而是 media_mid"，故留出切换。
        const fnMid = useMediaMid ? mediaMid : songmid
        const filename = filePrefix === 'RS02'
            ? `RS02${mediaMid}.mp3`
            : `${filePrefix}${fnMid}${fnMid}${ext}`
        // 带登录信息：VIP 歌曲必须有 uin + qm_keyst 才能拿到非空 purl
        const isLoggedIn = !!(auth?.uin && auth?.qmKeyst)
        const headers: Record<string, string> = { Referer: 'https://y.qq.com/' }
        if (isLoggedIn) {
            headers['Cookie'] = `uin=${auth!.uin}; qqmusic_key=${auth!.qmKeyst}; qm_keyst=${auth!.qmKeyst};`
        }
        // 关键：光把凭据放 Cookie 不够。一是 RN 安卓侧走 OkHttp，CookieJar 里
        // 若有同域 cookie 会覆盖手动设的 Cookie 头；二是新版取 vkey 的接口是从
        // comm 里读登录态的。所以 authst(=qm_keyst) + tmeLoginType 一起放进 comm。
        const authComm: Record<string, any> = buildAuthComm(auth)
        return axios.get(`https://u.y.qq.com/cgi-bin/musicu.fcg`, {
            params: {
                format: 'json',
                data: JSON.stringify({
                    comm: {
                        ct: 24,
                        cv: 4747474,
                        platform: 'yqq.json',
                        format: 'json',
                        inCharset: 'utf-8',
                        outCharset: 'utf-8',
                        notice: 0,
                        need_new_code: 1,
                        ...authComm,
                    },
                    req_0: {
                        module: 'music.vkey.GetVkey',
                        method: 'UrlGetVkey',
                        param: {
                            guid: guid,
                            songmid: [songmid],
                            songtype: [0],
                            filename: [filename],
                            uin: isLoggedIn ? auth!.uin : '',
                            loginflag: isLoggedIn ? 1 : 0,
                            platform: '23',
                            h5queryversion: 1,
                            nettype: '',
                            jsonpCallback: 'jsonp1',
                            cms: 0,
                            firstlogin: 1,
                            newver: 1,
                            nohash: 0,
                            format: 'json',
                            inCharset: 'utf-8',
                            outCharset: 'utf-8',
                            notice: 0,
                            needNewCode: 0,
                            songmid_pre: '',
                            soundname: '',
                            bitrate: 0,
                            quality: filePrefix,
                        },
                    },
                }),
            },
            headers,
        })
    },
    getMvUrl: (vid: string) => {
        // 获取MV播放URL（参考 jsososo/QQMusicApi）
        // module: gosrf.Stream.MvUrlProxy / method: GetMvUrls（注意是复数）
        // 返回: data[vid].mp4[].freeflow_url[]
        return axios.get(`https://u.y.qq.com/cgi-bin/musicu.fcg`, {
            params: {
                format: 'json',
                data: JSON.stringify({
                    comm: {
                        ct: 24,
                        cv: 4747474,
                    },
                    getMvUrl: {
                        module: 'gosrf.Stream.MvUrlProxy',
                        method: 'GetMvUrls',
                        param: {
                            vids: [vid],
                            request_typet: 10001,
                        },
                    },
                }),
            },
        })
    },
    searchSongs: (keyword: string, pageNo: number = 1, pageSize: number = 30) => {
        // 搜索歌曲（参考 jsososo/QQMusicApi，PC端接口）
        // module: music.search.SearchCgiService / method: DoSearchForQQMusicDesktop
        // 返回: data.music.search.SearchCgiService.data.body.song.list[]
        return axios.post(`https://u.y.qq.com/cgi-bin/musicu.fcg`, {
            comm: {
                ct: 23,
                cv: 0,
                format: 'json',
                inCharset: 'utf-8',
                outCharset: 'utf-8',
                notice: 0,
                platform: 'yqq.json',
                needNewCode: 1,
                uin: '0',
            },
            req_0: {
                module: 'music.search.SearchCgiService',
                method: 'DoSearchForQQMusicDesktop',
                param: {
                    query: keyword,
                    page_num: pageNo,
                    num_per_page: pageSize,
                    search_type: 0,
                    remoteplace: 'txt.mqq.all',
                    searchid: `${Date.now()}`,
                },
            },
        })
    },
    getAlbumDetail: (albumMid: string, num: number = 100) => {
        // 专辑详情 + 曲目列表一次取回
        // req_0: data.basicInfo / data.singer.singerList / data.company
        // req_1: data.songList[].songInfo / data.totalNum
        return axios.get(`https://u.y.qq.com/cgi-bin/musicu.fcg`, {
            params: {
                format: 'json',
                data: JSON.stringify({
                    comm: {
                        ct: 24,
                        cv: 4747474,
                        platform: 'yqq.json',
                        format: 'json',
                        inCharset: 'utf-8',
                        outCharset: 'utf-8',
                        notice: 0,
                        need_new_code: 1,
                    },
                    req_0: {
                        module: 'music.musichallAlbum.AlbumInfoServer',
                        method: 'GetAlbumDetail',
                        param: { albumMid },
                    },
                    req_1: {
                        module: 'music.musichallAlbum.AlbumSongList',
                        method: 'GetAlbumSongList',
                        param: { albumMid, begin: 0, num, order: 2 },
                    },
                }),
            },
        })
    },
    getSingerDetail: (singerMid: string, num: number = 50) => {
        // 歌手详情 + 热门歌曲一次取回
        // req_0: data.singer_list[0].basic_info / ex_info / pic / wiki
        // req_1: data.songList[].songInfo / data.totalNum
        // req_0 的 groupSong/wikiCnt 等为实测可用的参数组合，歌曲列表以 req_1 为准
        return axios.get(`https://u.y.qq.com/cgi-bin/musicu.fcg`, {
            params: {
                format: 'json',
                data: JSON.stringify({
                    comm: {
                        ct: 24,
                        cv: 4747474,
                        platform: 'yqq.json',
                        format: 'json',
                        inCharset: 'utf-8',
                        outCharset: 'utf-8',
                        notice: 0,
                        need_new_code: 1,
                    },
                    req_0: {
                        module: 'music.musichallSinger.SingerInfoInter',
                        method: 'GetSingerDetail',
                        param: {
                            singer_mids: [singerMid],
                            groupSong: 1,
                            groupAlbum: 1,
                            wikiCnt: 1,
                            songCnt: 3,
                            albumCnt: 1,
                        },
                    },
                    req_1: {
                        module: 'musichall.song_list_server',
                        method: 'GetSingerSongList',
                        param: { singerMid, begin: 0, num, order: 1 },
                    },
                }),
            },
        })
    }
}

export default api
