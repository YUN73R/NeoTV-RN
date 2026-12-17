import React, { useState, useCallback } from 'react'
import {
    View, Text, StyleSheet, TextInput, ScrollView, Platform,
    KeyboardAvoidingView, ActivityIndicator, Linking, Alert,
} from 'react-native'
import { User, Key, LogOut, ExternalLink, Info, CheckCircle2 } from 'lucide-react-native'
import { useAuth } from '../context/AuthContext'
import { useTheme, PRIMARY_COLOR_HEX } from '../context/ThemeContext'
import FocusableView from '../layouts/FocusableView'

const QQLogin: React.FC = () => {
    const { theme } = useTheme()
    const { auth, isLoggedIn, login, logout } = useAuth()
    const [uinInput, setUinInput] = useState(auth?.uin || '')
    const [keystInput, setKeystInput] = useState(auth?.qmKeyst || '')
    const [saving, setSaving] = useState(false)

    const handleSave = useCallback(async () => {
        const uin = uinInput.trim()
        const qmKeyst = keystInput.trim()
        if (!uin || !qmKeyst) {
            Alert.alert('提示', '请填写完整的 QQ 号和 qm_keyst')
            return
        }
        if (!/^\d{5,12}$/.test(uin)) {
            Alert.alert('提示', 'QQ 号格式不正确')
            return
        }
        if (qmKeyst.length < 20) {
            Alert.alert('提示', 'qm_keyst 长度异常，请检查是否完整复制')
            return
        }
        setSaving(true)
        try {
            await login({ uin, qmKeyst })
            Alert.alert('成功', '登录信息已保存，VIP 歌曲现在可以完整播放')
        } catch (e) {
            Alert.alert('错误', '保存失败，请重试')
        } finally {
            setSaving(false)
        }
    }, [uinInput, keystInput, login])

    const handleLogout = useCallback(async () => {
        Alert.alert('确认退出登录？', '退出后 VIP 歌曲将只能播放试听片段', [
            { text: '取消', style: 'cancel' },
            {
                text: '退出',
                style: 'destructive',
                onPress: async () => {
                    await logout()
                    setUinInput('')
                    setKeystInput('')
                },
            },
        ])
    }, [logout])

    const openYqq = useCallback(() => {
        Linking.openURL('https://y.qq.com/')
    }, [])

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={{ padding: 16, paddingBottom: 80 }}
                keyboardShouldPersistTaps="handled"
            >
                {/* 当前登录状态 */}
                <View style={[styles.statusCard, { backgroundColor: theme.card }]}>
                    {isLoggedIn ? (
                        <>
                            <View style={styles.statusHeader}>
                                <CheckCircle2 size={20} color={PRIMARY_COLOR_HEX} />
                                <Text style={[styles.statusTitle, { color: theme.text }]}>已登录 QQ 音乐</Text>
                            </View>
                            <Text style={[styles.statusText, { color: theme.textSecondary }]}>
                                QQ 号：{auth?.uin}
                            </Text>
                            {auth?.savedAt && (
                                <Text style={[styles.statusText, { color: theme.textSecondary }]}>
                                    登录时间：{new Date(auth.savedAt).toLocaleString('zh-CN')}
                                </Text>
                            )}
                            <View style={{ marginTop: 16 }}>
                                <FocusableView
                                    style={[styles.logoutBtn, { borderColor: theme.error }]}
                                    onPress={handleLogout}
                                    focusBorderRadius={8}
                                >
                                    <LogOut size={16} color={theme.error} />
                                    <Text style={[styles.logoutBtnText, { color: theme.error }]}>退出登录</Text>
                                </FocusableView>
                            </View>
                        </>
                    ) : (
                        <>
                            <View style={styles.statusHeader}>
                                <Info size={20} color={theme.textSecondary} />
                                <Text style={[styles.statusTitle, { color: theme.text }]}>未登录</Text>
                            </View>
                            <Text style={[styles.statusText, { color: theme.textSecondary }]}>
                                登录后可完整播放 VIP 歌曲
                            </Text>
                        </>
                    )}
                </View>

                {/* 输入区 */}
                <Text style={[styles.sectionTitle, { color: theme.text }]}>填写登录信息</Text>

                <View style={[styles.inputRow, { backgroundColor: theme.card }]}>
                    <User size={18} color={theme.textSecondary} />
                    <TextInput
                        style={[styles.input, { color: theme.text }]}
                        placeholder="QQ 号（纯数字）"
                        placeholderTextColor={theme.textTertiary}
                        value={uinInput}
                        onChangeText={setUinInput}
                        keyboardType="number-pad"
                        autoCapitalize="none"
                        autoCorrect={false}
                    />
                </View>

                <View style={[styles.inputRow, { backgroundColor: theme.card }]}>
                    <Key size={18} color={theme.textSecondary} />
                    <TextInput
                        style={[styles.input, { color: theme.text }]}
                        placeholder="qm_keyst（从浏览器复制）"
                        placeholderTextColor={theme.textTertiary}
                        value={keystInput}
                        onChangeText={setKeystInput}
                        autoCapitalize="none"
                        autoCorrect={false}
                        multiline={false}
                    />
                </View>

                <View style={styles.saveBtnWrap}>
                    <FocusableView
                        style={[styles.saveBtn, { backgroundColor: PRIMARY_COLOR_HEX }, saving && styles.btnDisabled]}
                        onPress={saving ? undefined : handleSave}
                        focusBorderRadius={8}
                        disabled={saving}
                    >
                        {saving ? (
                            <ActivityIndicator color="#fff" size="small" />
                        ) : (
                            <Text style={styles.saveBtnText}>保存登录信息</Text>
                        )}
                    </FocusableView>
                </View>

                {/* 帮助说明 */}
                <View style={[styles.helpCard, { backgroundColor: theme.card }]}>
                    <Text style={[styles.helpTitle, { color: theme.text }]}>如何获取 qm_keyst？</Text>
                    <Text style={[styles.helpStep, { color: theme.textSecondary }]}>
                        1. 在电脑浏览器打开 y.qq.com 并扫码登录
                    </Text>
                    <Text style={[styles.helpStep, { color: theme.textSecondary }]}>
                        2. 按 F12 打开开发者工具 → Application（应用）标签
                    </Text>
                    <Text style={[styles.helpStep, { color: theme.textSecondary }]}>
                        3. 左侧 Cookies → https://y.qq.com
                    </Text>
                    <Text style={[styles.helpStep, { color: theme.textSecondary }]}>
                        4. 找到 uin 和 qm_keyst 两个字段，复制其 Value 填入上方
                    </Text>
                    <Text style={[styles.helpNote, { color: theme.textTertiary }]}>
                        注：qm_keyst 有效期约 7-30 天，过期后需重新登录复制
                    </Text>
                    <View style={{ marginTop: 12 }}>
                        <FocusableView
                            style={[styles.linkBtn, { borderColor: theme.accent }]}
                            onPress={openYqq}
                            focusBorderRadius={6}
                        >
                            <ExternalLink size={14} color={theme.accent} />
                            <Text style={[styles.linkBtnText, { color: theme.accent }]}>打开 y.qq.com</Text>
                        </FocusableView>
                    </View>
                </View>
            </ScrollView>
        </KeyboardAvoidingView>
    )
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    statusCard: {
        borderRadius: 12,
        padding: 16,
        marginBottom: 24,
    },
    statusHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 8,
    },
    statusTitle: {
        fontSize: 16,
        fontWeight: 'bold',
    },
    statusText: {
        fontSize: 13,
        marginTop: 4,
    },
    logoutBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 10,
        borderRadius: 8,
        borderWidth: 1,
        gap: 8,
        alignSelf: 'flex-start',
        paddingHorizontal: 16,
    },
    logoutBtnText: {
        fontSize: 13,
        fontWeight: '600',
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        marginBottom: 12,
    },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        height: 48,
        borderRadius: 10,
        marginBottom: 12,
        gap: 10,
    },
    input: {
        flex: 1,
        fontSize: 14,
        paddingVertical: 0,
    },
    saveBtnWrap: {
        marginTop: 4,
        marginBottom: 24,
    },
    saveBtn: {
        height: 46,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    btnDisabled: {
        opacity: 0.6,
    },
    saveBtnText: {
        color: '#fff',
        fontSize: 15,
        fontWeight: 'bold',
    },
    helpCard: {
        borderRadius: 12,
        padding: 16,
    },
    helpTitle: {
        fontSize: 14,
        fontWeight: 'bold',
        marginBottom: 10,
    },
    helpStep: {
        fontSize: 12,
        lineHeight: 20,
        marginLeft: 4,
    },
    helpNote: {
        fontSize: 11,
        marginTop: 8,
        fontStyle: 'italic',
    },
    linkBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 6,
        borderWidth: 1,
        alignSelf: 'flex-start',
    },
    linkBtnText: {
        fontSize: 12,
        fontWeight: '600',
    },
})

export default QQLogin
