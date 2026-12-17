import React, { createContext, useContext, useReducer, useEffect, useCallback, useRef, useMemo } from 'react'
import { storage } from '../utils/storage'

export interface Song {
    songId?: number | string
    title: string
    singerName: string
    singerId?: number
    /** 歌手 mid，跳歌手页要用。榜单/搜索接口都带这个字段 */
    singerMid?: string
    albumMid?: string
    albumName?: string
    interval?: string
    grade?: string
    pay?: number | { pay_status?: number; pay_month?: number; pay_play?: number; pay_down?: number }
    action?: { pay?: number; grade?: string; msgpay?: number; icons?: number }
    rankValue?: string
    rank?: number
    mvid?: number
    mv?: number | { vid?: string; id?: number }
    file?: {
        size_128mp3?: number
        size_320mp3?: number
        size_flac?: number
        size_hires?: number
        size_try?: number
        media_mid?: string
    }
    mid?: string
    rankType?: number
    fileid?: number
    cover?: string
    url?: string
    lyric?: string
}

export interface LyricLine {
    time: number
    text: string
}

export type PlayMode = 'sequence' | 'loop' | 'shuffle'

interface MusicState {
    currentSong: Song | null
    playlist: Song[]
    currentIndex: number
    isPlaying: boolean
    progress: number
    duration: number
    isFullscreen: boolean
    showLyrics: boolean
    showPlaylist: boolean
    lyrics: LyricLine[]
    currentLyricIndex: number
    playMode: PlayMode
    volume: number
    isMuted: boolean
    mvMode: boolean
    currentQuality: string  // 当前播放音质前缀（M500/M800/F000/RS02 等）
    isTrial: boolean        // 当前歌曲是否为试听片段
    showQualityPicker: boolean  // 是否显示音质切换面板
}

type MusicAction =
    | { type: 'PLAY_SONG'; song: Song; playlist: Song[]; index: number }
    | { type: 'TOGGLE_PLAY' }
    | { type: 'PLAY' }
    | { type: 'PAUSE' }
    | { type: 'NEXT' }
    | { type: 'PREV' }
    | { type: 'SEEK'; progress: number }
    | { type: 'SET_PROGRESS'; progress: number }
    | { type: 'SET_DURATION'; duration: number }
    | { type: 'TOGGLE_FULLSCREEN' }
    | { type: 'SET_FULLSCREEN'; value: boolean }
    | { type: 'TOGGLE_LYRICS' }
    | { type: 'SET_LYRICS'; lyrics: LyricLine[] }
    | { type: 'SET_CURRENT_LYRIC'; index: number }
    | { type: 'TOGGLE_PLAYLIST' }
    | { type: 'SET_PLAYLIST'; playlist: Song[] }
    | { type: 'SET_PLAY_MODE'; mode: PlayMode }
    | { type: 'CLEAR' }
    | { type: 'SET_VOLUME'; volume: number }
    | { type: 'TOGGLE_MUTE' }
    | { type: 'SET_MV_MODE'; value: boolean }
    | { type: 'SET_QUALITY'; quality: string; isTrial: boolean }
    | { type: 'TOGGLE_QUALITY_PICKER'; value?: boolean }
    | { type: 'HYDRATE'; state: Partial<MusicState> }

const initialState: MusicState = {
    currentSong: null,
    playlist: [],
    currentIndex: -1,
    isPlaying: false,
    progress: 0,
    duration: 0,
    isFullscreen: false,
    showLyrics: false,
    showPlaylist: false,
    lyrics: [],
    currentLyricIndex: -1,
    playMode: 'sequence',
    volume: 0.8,
    isMuted: false,
    mvMode: false,
    currentQuality: '',
    isTrial: false,
    showQualityPicker: false,
}

const STORAGE_KEY = 'aifreetvapp_music_player'

const loadState = async (): Promise<Partial<MusicState> | null> => {
    try {
        const raw = await storage.getItem(STORAGE_KEY)
        if (!raw) return null
        const parsed = JSON.parse(raw)
        return parsed
    } catch {
        return null
    }
}

const saveState = async (state: MusicState) => {
    try {
        const toSave = {
            currentSong: state.currentSong,
            playlist: state.playlist,
            currentIndex: state.currentIndex,
            progress: state.progress,
            playMode: state.playMode,
        }
        await storage.setItem(STORAGE_KEY, JSON.stringify(toSave))
    } catch {}
}

function musicReducer(state: MusicState, action: MusicAction): MusicState {
    switch (action.type) {
        case 'HYDRATE':
            return { ...state, ...action.state, isPlaying: false, showLyrics: false, showPlaylist: false, isFullscreen: false }
        case 'PLAY_SONG':
            return {
                ...state,
                currentSong: action.song,
                playlist: action.playlist,
                currentIndex: action.index,
                isPlaying: true,
                progress: 0,
                duration: 0,
                lyrics: [],
                currentLyricIndex: -1,
                isFullscreen: true,
                showLyrics: false,
            }
        case 'TOGGLE_PLAY':
            return { ...state, isPlaying: !state.isPlaying }
        case 'PLAY':
            return { ...state, isPlaying: true }
        case 'PAUSE':
            return { ...state, isPlaying: false }
        case 'NEXT': {
            if (state.playlist.length === 0) return state
            let newIndex: number
            if (state.playMode === 'shuffle') {
                newIndex = Math.floor(Math.random() * state.playlist.length)
            } else {
                newIndex = (state.currentIndex + 1) % state.playlist.length
            }
            return {
                ...state,
                currentSong: state.playlist[newIndex],
                currentIndex: newIndex,
                progress: 0,
                duration: 0,
                lyrics: [],
                currentLyricIndex: -1,
                isPlaying: true,
            }
        }
        case 'PREV': {
            if (state.playlist.length === 0) return state
            let newIndex: number
            if (state.playMode === 'shuffle') {
                newIndex = Math.floor(Math.random() * state.playlist.length)
            } else {
                newIndex = (state.currentIndex - 1 + state.playlist.length) % state.playlist.length
            }
            return {
                ...state,
                currentSong: state.playlist[newIndex],
                currentIndex: newIndex,
                progress: 0,
                duration: 0,
                lyrics: [],
                currentLyricIndex: -1,
                isPlaying: true,
            }
        }
        case 'SEEK':
            return { ...state, progress: action.progress }
        case 'SET_PROGRESS':
            return { ...state, progress: action.progress }
        case 'SET_DURATION':
            return { ...state, duration: action.duration }
        case 'TOGGLE_FULLSCREEN':
            return { ...state, isFullscreen: !state.isFullscreen }
        case 'SET_FULLSCREEN':
            return { ...state, isFullscreen: action.value }
        case 'TOGGLE_LYRICS':
            return { ...state, showLyrics: !state.showLyrics, showPlaylist: false }
        case 'SET_LYRICS':
            return { ...state, lyrics: action.lyrics }
        case 'SET_CURRENT_LYRIC':
            return { ...state, currentLyricIndex: action.index }
        case 'TOGGLE_PLAYLIST':
            return { ...state, showPlaylist: !state.showPlaylist, showLyrics: false }
        case 'SET_PLAYLIST':
            return { ...state, playlist: action.playlist }
        case 'SET_PLAY_MODE':
            return { ...state, playMode: action.mode }
        case 'CLEAR':
            return { ...initialState }
        case 'SET_VOLUME':
            return { ...state, volume: action.volume }
        case 'TOGGLE_MUTE':
            return { ...state, isMuted: !state.isMuted }
        case 'SET_MV_MODE':
            return { ...state, mvMode: action.value }
        case 'SET_QUALITY':
            return { ...state, currentQuality: action.quality, isTrial: action.isTrial }
        case 'TOGGLE_QUALITY_PICKER':
            return { ...state, showQualityPicker: action.value !== undefined ? action.value : !state.showQualityPicker }
        default:
            return state
    }
}

interface MusicContextValue {
    state: MusicState
    playSong: (song: Song, playlist: Song[], index?: number) => void
    togglePlay: () => void
    play: () => void
    pause: () => void
    nextSong: () => void
    prevSong: () => void
    seekTo: (progress: number) => void
    setProgress: (progress: number) => void
    setDuration: (duration: number) => void
    toggleFullscreen: () => void
    setFullscreen: (value: boolean) => void
    toggleLyrics: () => void
    setLyrics: (lyrics: LyricLine[]) => void
    setCurrentLyric: (index: number) => void
    togglePlaylist: () => void
    setPlaylist: (playlist: Song[]) => void
    setPlayMode: (mode: PlayMode) => void
    clearPlayer: () => void
    setVolume: (volume: number) => void
    toggleMute: () => void
    setMvMode: (value: boolean) => void
    setQuality: (quality: string, isTrial: boolean) => void
    toggleQualityPicker: (value?: boolean) => void
}

const MusicContext = createContext<MusicContextValue | null>(null)

export const MusicProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [state, dispatch] = useReducer(musicReducer, initialState)
    const hydrated = useRef(false)

    useEffect(() => {
        if (hydrated.current) return
        hydrated.current = true
        loadState().then((saved) => {
            if (saved && saved.currentSong) {
                dispatch({ type: 'HYDRATE', state: saved })
            }
        })
    }, [])

    useEffect(() => {
        if (hydrated.current && state.currentSong) {
            saveState(state)
        }
    }, [state.currentSong, state.playlist, state.currentIndex, state.progress, state.playMode])

    const playSong = useCallback((song: Song, playlist: Song[], index?: number) => {
        const idx = index ?? playlist.findIndex((s) => s.songId === song.songId)
        dispatch({ type: 'PLAY_SONG', song, playlist, index: idx >= 0 ? idx : 0 })
    }, [])

    const togglePlay = useCallback(() => dispatch({ type: 'TOGGLE_PLAY' }), [])
    const play = useCallback(() => dispatch({ type: 'PLAY' }), [])
    const pause = useCallback(() => dispatch({ type: 'PAUSE' }), [])
    const nextSong = useCallback(() => dispatch({ type: 'NEXT' }), [])
    const prevSong = useCallback(() => dispatch({ type: 'PREV' }), [])
    const seekTo = useCallback((progress: number) => dispatch({ type: 'SEEK', progress }), [])
    const setProgress = useCallback((progress: number) => dispatch({ type: 'SET_PROGRESS', progress }), [])
    const setDuration = useCallback((duration: number) => dispatch({ type: 'SET_DURATION', duration }), [])
    const toggleFullscreen = useCallback(() => dispatch({ type: 'TOGGLE_FULLSCREEN' }), [])
    const setFullscreen = useCallback((value: boolean) => dispatch({ type: 'SET_FULLSCREEN', value }), [])
    const toggleLyrics = useCallback(() => dispatch({ type: 'TOGGLE_LYRICS' }), [])
    const setLyrics = useCallback((lyrics: LyricLine[]) => dispatch({ type: 'SET_LYRICS', lyrics }), [])
    const setCurrentLyric = useCallback((index: number) => dispatch({ type: 'SET_CURRENT_LYRIC', index }), [])
    const togglePlaylist = useCallback(() => dispatch({ type: 'TOGGLE_PLAYLIST' }), [])
    const setPlaylist = useCallback((playlist: Song[]) => dispatch({ type: 'SET_PLAYLIST', playlist }), [])
    const setPlayMode = useCallback((mode: PlayMode) => dispatch({ type: 'SET_PLAY_MODE', mode }), [])
    const clearPlayer = useCallback(() => {
        storage.removeItem(STORAGE_KEY)
        dispatch({ type: 'CLEAR' })
    }, [])
    const setVolume = useCallback((volume: number) => dispatch({ type: 'SET_VOLUME', volume }), [])
    const toggleMute = useCallback(() => dispatch({ type: 'TOGGLE_MUTE' }), [])
    const setMvMode = useCallback((value: boolean) => dispatch({ type: 'SET_MV_MODE', value }), [])
    const setQuality = useCallback((quality: string, isTrial: boolean) => dispatch({ type: 'SET_QUALITY', quality, isTrial }), [])
    const toggleQualityPicker = useCallback((value?: boolean) => dispatch({ type: 'TOGGLE_QUALITY_PICKER', value }), [])

    const value: MusicContextValue = useMemo(() => ({
        state,
        playSong,
        togglePlay,
        play,
        pause,
        nextSong,
        prevSong,
        seekTo,
        setProgress,
        setDuration,
        toggleFullscreen,
        setFullscreen,
        toggleLyrics,
        setLyrics,
        setCurrentLyric,
        togglePlaylist,
        setPlaylist,
        setPlayMode,
        clearPlayer,
        setVolume,
        toggleMute,
        setMvMode,
        setQuality,
        toggleQualityPicker,
    }), [state, playSong, togglePlay, play, pause, nextSong, prevSong, seekTo, setProgress, setDuration, toggleFullscreen, setFullscreen, toggleLyrics, setLyrics, setCurrentLyric, togglePlaylist, setPlaylist, setPlayMode, clearPlayer, setVolume, toggleMute, setMvMode, setQuality, toggleQualityPicker])

    return <MusicContext.Provider value={value}>{children}</MusicContext.Provider>
}

export const useMusic = (): MusicContextValue => {
    const ctx = useContext(MusicContext)
    if (!ctx) {
        throw new Error('useMusic must be used within a MusicProvider')
    }
    return ctx
}