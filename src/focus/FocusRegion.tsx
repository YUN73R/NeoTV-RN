import React, { useMemo } from 'react'
import { TVFocusGuideView, ViewProps } from 'react-native'
import { RegionPathProvider } from './FocusContext'

export type TrapDirection = 'up' | 'down' | 'left' | 'right'

export interface FocusRegionProps extends ViewProps {
    /** 区域标识，用于焦点日志，将来 B 引擎用它做寻址 */
    id: string
    /**
     * 进入区域时把焦点落到第一个可聚焦子元素，再次进入时恢复上次的位置。
     * 一屏里通常只在"入口区域"开启；离开又回来的记忆能力也来自这个 prop，
     * 所以被弹层覆盖的底层内容也应该开启，关闭弹层后焦点才能回到原处。
     */
    autoFocus?: boolean
    /**
     * 本屏挂载时把焦点落到这个区域。**一屏最多一个**。
     *
     * autoFocus 只在"焦点进入区域时"生效，不负责挂载时的首次落焦；挂载时
     * 安卓默认聚焦视图树里第一个可聚焦元素。需要指定入口的屏用这个 prop。
     */
    initialFocus?: boolean
    /** 陷焦。true = 四个方向全陷；数组 = 只陷指定方向 */
    trap?: boolean | TrapDirection[]
    children: React.ReactNode
}

/**
 * 焦点区域。
 *
 * TV 的焦点是"区域"的事而不是"元素"的事：进入区域落哪、回来记不记得、
 * 要不要把焦点关在里面，都由区域决定。叶子（FocusableView）只负责可聚焦
 * 和显示焦点态，不允许声明初始焦点 —— 这是整套设计最关键的一条约束。
 *
 * A 方案下直接映射到 TVFocusGuideView；将来换 B 方案时，这个组件的实现
 * 换成向 JS 引擎注册，调用点不用改。
 */
const FocusRegion: React.FC<FocusRegionProps> = ({
    id,
    autoFocus = false,
    initialFocus = false,
    trap = false,
    children,
    ...viewProps
}) => {
    const trapProps = useMemo(() => {
        if (trap === true) {
            return { trapFocusUp: true, trapFocusDown: true, trapFocusLeft: true, trapFocusRight: true }
        }
        if (Array.isArray(trap)) {
            return {
                trapFocusUp: trap.includes('up'),
                trapFocusDown: trap.includes('down'),
                trapFocusLeft: trap.includes('left'),
                trapFocusRight: trap.includes('right'),
            }
        }
        return {}
    }, [trap])

    return (
        <TVFocusGuideView
            autoFocus={autoFocus}
            hasTVPreferredFocus={initialFocus || undefined}
            {...trapProps}
            {...viewProps}
        >
            <RegionPathProvider id={id}>{children}</RegionPathProvider>
        </TVFocusGuideView>
    )
}

/**
 * 弹层/模态的焦点陷阱：四向陷焦 + 自动落焦。
 *
 * 关闭后焦点如何回到原处？靠底层内容自己那个 autoFocus 区域的"记忆上次位置"
 * 能力，而不是这里主动还原 —— A 方案下 JS 读不到当前焦点，做不了主动还原。
 * 所以凡是会被弹层覆盖的内容，它的外层区域必须开 autoFocus。
 */
export const FocusTrap: React.FC<Omit<FocusRegionProps, 'trap' | 'autoFocus'>> = (props) => (
    <FocusRegion {...props} autoFocus trap />
)

export default FocusRegion
