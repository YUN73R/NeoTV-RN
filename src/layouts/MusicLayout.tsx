import React, { useEffect, useRef, useCallback } from 'react'
import { View, StyleSheet, BackHandler, ImageBackground } from 'react-native'
import { NavigationContainer, NavigationIndependentTree, useNavigationContainerRef } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import type { MusicStackParamList } from '../types/navigation'
import { useMusic } from '../context/MusicContext'
import MusicPlayer from '../components/MusicPlayer'
import MusicHomeScreen from '../music/Home'
import RanklistScreen from '../music/Ranklist'
import MvPlayScreen from '../music/MvPlay'
import MusicSearchScreen from '../music/Search'
import QQLoginScreen from '../music/QQLogin'
import AlbumDetailScreen from '../music/Album'
import SingerDetailScreen from '../music/Singer'

const MusicStack = createNativeStackNavigator<MusicStackParamList>()

interface MusicLayoutProps {
    onBack: () => void
    onNavigate: (screenName: string, params?: any) => void
}

const MusicLayout: React.FC<MusicLayoutProps> = ({ onBack }) => {
    const { state: musicState, toggleFullscreen, togglePlaylist, toggleQualityPicker, pause, play, setMvMode } = useMusic()
    const musicNavRef = useNavigationContainerRef<MusicStackParamList>()

    // 返回键优先级：关闭弹窗 → 退出全屏 → 返回上一页 → 退出音乐
    useEffect(() => {
        const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
            if (musicState.showQualityPicker) {
                toggleQualityPicker(false)
                return true
            }
            if (musicState.showPlaylist) {
                togglePlaylist()
                return true
            }
            if (musicState.isFullscreen) {
                toggleFullscreen()
                return true
            }
            if (musicNavRef.current?.canGoBack()) {
                musicNavRef.current?.goBack()
                return true
            }
            onBack()
            return true
        })
        return () => backHandler.remove()
    }, [musicState.isFullscreen, musicState.showQualityPicker, musicState.showPlaylist, toggleFullscreen, togglePlaylist, toggleQualityPicker, onBack, musicNavRef])

    // 播放MV：暂停歌曲 + 隐藏播放器 + 跳转MV页面
    const handlePlayMv = useCallback((song: any) => {
        pause()
        setMvMode(true)
        musicNavRef.current?.navigate('MvPlay', { song })
    }, [musicNavRef, pause, setMvMode])

    // 打开专辑页 / 歌手页：全屏播放器是 zIndex 1000 的浮层，
    // 不先退出全屏的话跳过去也被它盖住，所以这里要先收起来
    const handleOpenAlbum = useCallback((song: any) => {
        if (!song?.albumMid) return
        if (musicState.isFullscreen) toggleFullscreen()
        musicNavRef.current?.navigate('AlbumDetail', {
            albumMid: song.albumMid,
            albumName: song.albumName,
            singerName: song.singerName,
        })
    }, [musicNavRef, musicState.isFullscreen, toggleFullscreen])

    const handleOpenSinger = useCallback((song: any) => {
        if (!song?.singerMid) return
        if (musicState.isFullscreen) toggleFullscreen()
        musicNavRef.current?.navigate('SingerDetail', {
            singerMid: song.singerMid,
            singerName: song.singerName,
        })
    }, [musicNavRef, musicState.isFullscreen, toggleFullscreen])

    // 退出音乐页时暂停播放，确保下次进入不会自动播放
    useEffect(() => {
        return () => {
            pause()
        }
    }, [pause])

    return (
        <View style={styles.container}>
            {/* 底层背景：Screen contentStyle 的 paddingBottom 区域会透出这张背景（而非白色） */}
            <ImageBackground
                style={styles.bg}
                source={require('../assets/images/music-background.jpg')}
                resizeMode="cover"
            >
                <NavigationIndependentTree>
                    <NavigationContainer ref={musicNavRef}>
                        <MusicStack.Navigator
                            screenOptions={{
                                headerShown: false,
                                contentStyle: { backgroundColor: 'transparent' },
                            }}
                        >
                            <MusicStack.Screen name="MusicHome">
                                {() => <MusicHomeScreen onBack={onBack} />}
                            </MusicStack.Screen>
                            <MusicStack.Screen name="Ranklist">
                                {({ route }) => <RanklistScreen topItem={route.params?.topItem} />}
                            </MusicStack.Screen>
                            {/* MV页面不需要底部边距（播放器已隐藏 + 全屏视频） */}
                            <MusicStack.Screen name="MvPlay">
                                {({ route }) => <MvPlayScreen song={route.params?.song} />}
                            </MusicStack.Screen>
                            {/* 搜索页面 */}
                            <MusicStack.Screen name="Search">
                                {({ navigation }) => <MusicSearchScreen onBack={() => navigation.goBack()} />}
                            </MusicStack.Screen>
                            {/* QQ音乐登录页 */}
                            <MusicStack.Screen name="QQLogin">
                                {() => <QQLoginScreen />}
                            </MusicStack.Screen>
                            {/* 专辑页 / 歌手页：从全屏播放器的专辑名、歌手名点进来 */}
                            <MusicStack.Screen name="AlbumDetail">
                                {({ route }) => (
                                    <AlbumDetailScreen
                                        albumMid={route.params?.albumMid}
                                        albumName={route.params?.albumName}
                                        singerName={route.params?.singerName}
                                    />
                                )}
                            </MusicStack.Screen>
                            <MusicStack.Screen name="SingerDetail">
                                {({ route }) => (
                                    <SingerDetailScreen
                                        singerMid={route.params?.singerMid}
                                        singerName={route.params?.singerName}
                                    />
                                )}
                            </MusicStack.Screen>
                        </MusicStack.Navigator>
                    </NavigationContainer>
                </NavigationIndependentTree>
                {/* 常驻播放器：MV 模式下不卸载组件（避免进度丢失），通过 hidden prop 隐藏视图 */}
                <MusicPlayer
                    onPlayMv={handlePlayMv}
                    onOpenAlbum={handleOpenAlbum}
                    onOpenSinger={handleOpenSinger}
                    hidden={musicState.mvMode}
                />
            </ImageBackground>
        </View>
    )
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    bg: {
        flex: 1,
        width: '100%',
        height: '100%',
    },
})

export default MusicLayout
