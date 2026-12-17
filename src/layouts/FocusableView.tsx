import React, { useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, Platform, Pressable, Animated } from 'react-native'
import { PRIMARY_COLOR_HEX } from '../context/ThemeContext'
import { useFocusTracker, useRegionPath } from '../focus/FocusContext'

/**
 * 可聚焦叶子。职责只有两件：可聚焦、显示焦点态。
 *
 * 刻意不提供声明初始焦点的能力（原来的 ferredFocus / hasTVPreferredFocus 已移除）：
 * 一屏里若有多个叶子各自声明，谁赢取决于视图树顺序，不可推理。初始焦点由
 * FocusRegion 的 autoFocus 在区域层决定。
 */
interface FocusableViewProps {
    children: React.ReactNode
    style?: any
    onPress?: (e?: any) => void
    onLongPress?: () => void
    onFocus?: () => void
    onBlur?: () => void
    onLayout?: (e: any) => void
    disabled?: boolean
    focusBorderRadius?: number
    focusBorderColor?: string
    backgroundColor?: string
    /** 焦点日志里的可读标识，缺省时自动编号 */
    focusId?: string
}

export const FOCUS_BORDER_WIDTH = 2
export const FOCUS_GLOW_OFFSET = 0

let autoIdSeq = 0

const FocusableView: React.FC<FocusableViewProps> = ({
    children,
    style,
    onPress,
    onLongPress,
    onFocus,
    onBlur,
    onLayout,
    disabled = false,
    focusBorderRadius,
    focusBorderColor,
    backgroundColor,
    focusId,
}) => {
    const [isFocused, setIsFocused] = useState(false)
    const { report } = useFocusTracker()
    const regionPath = useRegionPath()

    const autoId = useRef<number | null>(null)
    if (autoId.current === null) autoId.current = ++autoIdSeq
    const trackId = useMemo(() => {
        const leaf = focusId ?? `#${autoId.current}`
        return regionPath ? `${regionPath}/${leaf}` : leaf
    }, [regionPath, focusId])

    const borderAnim = useRef(new Animated.Value(0)).current
    useEffect(() => {
        Animated.timing(borderAnim, {
            toValue: isFocused ? 1 : 0,
            duration: 200,
            delay: 0,
            useNativeDriver: true,
        }).start()
    }, [isFocused, borderAnim])

    const handleFocus = () => {
        setIsFocused(true)
        report(trackId, true)
        onFocus?.()
    }

    const handleBlur = () => {
        setIsFocused(false)
        report(trackId, false)
        onBlur?.()
    }

    // 这里要判断的是"有焦点系统的原生端"，不要收窄成 Platform.isTV：
    // 未设 EXPO_TV=1 打出的手机变体、以及普通安卓模拟器上 Platform.isTV 为 false，
    // 但方向键的 focus 事件照样触发，收窄会导致聚焦边框整个不显示。
    const isTV = Platform.isTV || Platform.OS === 'android' || Platform.OS === 'ios'
    const borderColor = focusBorderColor || PRIMARY_COLOR_HEX
    const borderRadius = focusBorderRadius ?? (Array.isArray(style) ? (style as any)?.[0]?.borderRadius : (style as any)?.borderRadius)

    return (
        <Pressable
            onPress={onPress}
            onLongPress={onLongPress}
            onFocus={handleFocus}
            onBlur={handleBlur}
            onLayout={onLayout}
            disabled={disabled}
            isTVSelectable={!disabled}
            style={[
                styles.baseStyle,
                style,
            ]}
        >
            {/* 外发光边框层 - 绝对定位，不影响布局 */}
            {isFocused && isTV && (
                <Animated.View
                    style={[
                        styles.glowBorder,
                        {
                            borderColor,
                            borderRadius,
                            backgroundColor: backgroundColor || 'transparent',
                            opacity: borderAnim,
                        },
                    ]}
                ></Animated.View>
            )}
            {children}
        </Pressable>
    )
}

const styles = StyleSheet.create({
    baseStyle: {
        position: 'relative',
    },
    glowBorder: {
        position: 'absolute',
        zIndex: 99,
        borderStyle: 'solid',
        borderWidth: FOCUS_BORDER_WIDTH,
        inset: FOCUS_GLOW_OFFSET,
    },
})

export default FocusableView
