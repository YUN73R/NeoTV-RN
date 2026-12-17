import React, { createContext, useCallback, useContext, useMemo, useRef } from 'react'

/**
 * 焦点观测层。
 *
 * A 方案（依赖平台寻焦）下 JS 无法主动查询"谁持有焦点"，只能由叶子在
 * onFocus / onBlur 时上报。这一层的作用有两个：
 *   1. __DEV__ 下打印焦点迁移链，TV 调试基本全靠它
 *   2. 将来若换成 B 方案（JS 自建焦点引擎），叶子的注册入口已经在这里，
 *      86 处调用点不需要改动
 *
 * 注意：当前焦点存在 ref 里，不进 state —— 否则每次焦点变化都会重渲染整棵树。
 */

type FocusListener = (current: string | null, previous: string | null) => void

interface FocusTrackerValue {
    /** 叶子上报焦点变化 */
    report: (id: string, focused: boolean) => void
    /** 读当前焦点标识（ref 语义，不触发重渲染） */
    getCurrent: () => string | null
    /** 订阅焦点迁移，供 dev overlay 之类的消费方使用 */
    subscribe: (fn: FocusListener) => () => void
}

const noop = () => {}

const FocusTrackerContext = createContext<FocusTrackerValue>({
    report: noop,
    getCurrent: () => null,
    subscribe: () => noop,
})

export const FocusTrackerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const currentRef = useRef<string | null>(null)
    const listeners = useRef(new Set<FocusListener>())

    const report = useCallback((id: string, focused: boolean) => {
        const previous = currentRef.current
        if (focused) {
            if (previous === id) return
            currentRef.current = id
        } else {
            // 只有仍然记着自己时才清空：blur 往往晚于下一个元素的 focus 到达
            if (previous !== id) return
            currentRef.current = null
        }
        const current = currentRef.current
        if (__DEV__) {
            console.log(`[focus] ${previous ?? '∅'} → ${current ?? '∅'}`)
        }
        listeners.current.forEach((fn) => fn(current, previous))
    }, [])

    const getCurrent = useCallback(() => currentRef.current, [])

    const subscribe = useCallback((fn: FocusListener) => {
        listeners.current.add(fn)
        return () => { listeners.current.delete(fn) }
    }, [])

    const value = useMemo<FocusTrackerValue>(
        () => ({ report, getCurrent, subscribe }),
        [report, getCurrent, subscribe]
    )

    return <FocusTrackerContext.Provider value={value}>{children}</FocusTrackerContext.Provider>
}

export const useFocusTracker = (): FocusTrackerValue => useContext(FocusTrackerContext)

/**
 * 区域路径 context。FocusRegion 往下传自己的 id，叶子拼成 `region/leaf` 形式的
 * 标识，日志里能直接看出焦点落在哪个区域。
 */
const RegionPathContext = createContext<string>('')

export const RegionPathProvider: React.FC<{ id: string; children: React.ReactNode }> = ({ id, children }) => {
    const parent = useContext(RegionPathContext)
    const path = useMemo(() => (parent ? `${parent}/${id}` : id), [parent, id])
    return <RegionPathContext.Provider value={path}>{children}</RegionPathContext.Provider>
}

export const useRegionPath = (): string => useContext(RegionPathContext)
