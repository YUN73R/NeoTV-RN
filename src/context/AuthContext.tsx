import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { storage } from '../utils/storage'

export interface QQMusicAuth {
    uin: string         // QQ 号
    qmKeyst: string     // QQ 音乐登录令牌（cookie 中的 qm_keyst）
    nickname?: string   // 昵称（可选，仅用于展示）
    savedAt?: number    // 保存时间戳
}

interface AuthContextValue {
    auth: QQMusicAuth | null
    isLoggedIn: boolean
    login: (info: QQMusicAuth) => Promise<void>
    logout: () => Promise<void>
    getCookieHeader: () => string  // 拼接成 Cookie 字符串供 axios 使用
    getUin: () => string
}

const AUTH_STORAGE_KEY = 'aifreetvapp_qqmusic_auth'

/**
 * 内置默认凭据。没有保存过登录信息时（包括退出登录之后）回退到这一份，
 * 这样 VIP 歌曲开箱就能完整播放，不用每台设备手动登录一次。
 *
 * ⚠️ 两点必须知道：
 * 1. 本仓库的 remote 是**公开仓库** github.com/YUN73R/neotv。这段代码一旦
 *    提交并推送，任何人都能拿到这个 QQ 音乐账号的登录态。推送前务必确认，
 *    或改成从未跟踪的本地文件读取（见文件末尾注释）。
 * 2. qm_keyst 有效期约 7–30 天。过期后 VIP 歌曲会重新变成
 *    result=104003（getSongUrl 的日志里能看到），需要回来更新这里。
 */
const DEFAULT_AUTH: QQMusicAuth = {
    uin: '599526934',
    qmKeyst: 'Q_H_L_63k3NSlvVnPnVVUaC6wj0mPEFGcWbbOCTGkSjI2_mJ-NGbMLBnDCDsj0ClL1k__l8Qvn0iZyK_h64xQIdS3_fPwFt',
}

const AuthContext = createContext<AuthContextValue | null>(null)

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    // 初值直接用内置默认，首帧就是"已登录"状态，避免开屏瞬间取到未登录凭据
    const [auth, setAuth] = useState<QQMusicAuth | null>(DEFAULT_AUTH)

    useEffect(() => {
        storage.getItem(AUTH_STORAGE_KEY).then((raw) => {
            if (!raw) return // 没存过 → 保持内置默认
            try {
                const parsed = JSON.parse(raw)
                // 存过但内容不完整时也退回默认，不要把 auth 置空
                if (parsed?.uin && parsed?.qmKeyst) setAuth(parsed)
            } catch {}
        })
    }, [])

    const login = useCallback(async (info: QQMusicAuth) => {
        const toSave: QQMusicAuth = { ...info, savedAt: Date.now() }
        await storage.setItem(AUTH_STORAGE_KEY, JSON.stringify(toSave))
        setAuth(toSave)
    }, [])

    const logout = useCallback(async () => {
        await storage.removeItem(AUTH_STORAGE_KEY)
        // 退回内置默认，而不是完全未登录 —— 语义是"没有自己的登录信息时用默认的"。
        // 想真正测未登录路径，把 DEFAULT_AUTH 的两个字段临时改成空串。
        setAuth(DEFAULT_AUTH)
    }, [])

    const getCookieHeader = useCallback((): string => {
        if (!auth?.uin || !auth?.qmKeyst) return ''
        // QQ 音乐 web 端 cookie 关键字段
        return `uin=${auth.uin}; qqmusic_key=${auth.qmKeyst}; qm_keyst=${auth.qmKeyst};`
    }, [auth])

    const getUin = useCallback((): string => auth?.uin || '', [auth])

    return (
        <AuthContext.Provider
            value={{ auth, isLoggedIn: !!auth?.uin && !!auth?.qmKeyst, login, logout, getCookieHeader, getUin }}
        >
            {children}
        </AuthContext.Provider>
    )
}

export const useAuth = (): AuthContextValue => {
    const ctx = useContext(AuthContext)
    if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
    return ctx
}
