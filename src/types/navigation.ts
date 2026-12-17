export interface MovieItem {
    id: string
    title: string
    pic?: {
        normal?: string
        large?: string
        small?: string
    }
    cover_url?: string
    url?: string
    rating?: number
    country?: string
}

export interface HistoryItem {
    id: string
    title: string
    cover_url: string
    rating?: number
    timestamp: number
    movie?: MovieItem
}

export interface FavoriteItem {
    id: string
    title: string
    cover_url: string
    rating?: number
    favoriteTime: number
    movie?: MovieItem
}

export type RootStackParamList = {
    Home: undefined
    Detail: { movie: MovieItem }
    Live: undefined
    Settings: undefined
    History: undefined
    Favorites: undefined
    Search: undefined
    Recommend: undefined
    Music: undefined
};

// 音乐模块嵌套路由
export type MusicStackParamList = {
    MusicHome: undefined
    Ranklist: { topItem: any }
    MvPlay: { song: any }
    Search: undefined
    QQLogin: undefined
    AlbumDetail: { albumMid: string; albumName?: string; singerName?: string }
    SingerDetail: { singerMid: string; singerName?: string }
};

