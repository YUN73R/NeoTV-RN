import { useCallback, useEffect, useRef } from 'react'

/**
 * 防抖 hook。
 *
 * 用 ref 持有最新的 fn，所以返回的函数身份是稳定的（只随 delay 变化）——
 * 可以安全地放进 useEffect 依赖里，不会因为 fn 每次渲染重建而反复触发。
 * 卸载时清掉未触发的定时器，避免请求回来后对已卸载组件 setState。
 */
export function useDebounce<T extends (...args: any[]) => void>(fn: T, delay = 300) {
    const fnRef = useRef(fn)
    fnRef.current = fn
    const timerRef = useRef<any>(null)

    useEffect(() => () => {
        if (timerRef.current) clearTimeout(timerRef.current)
    }, [])

    return useCallback((...args: Parameters<T>) => {
        if (timerRef.current) clearTimeout(timerRef.current)
        timerRef.current = setTimeout(() => {
            fnRef.current(...args)
            timerRef.current = null
        }, delay)
    }, [delay])
}

export default useDebounce
