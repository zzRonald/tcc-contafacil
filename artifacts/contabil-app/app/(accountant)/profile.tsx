import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListUsers,
  useCreateUser,
  getListUsersQueryKey,
} from "@workspace/api-client-react";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/context/AuthContext";

interface UserForm { name: string; username: string; password: string; email: string; role: "accountant" | "client"; }
const emptyForm: UserForm = { name: "", username: "", password: "", email: "", role: "client" };

export default function AccountantProfile() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const qc = useQueryClient();

  const [showUserModal, setShowUserModal] = useState(false);
  const [form, setForm] = useState<UserForm>(emptyForm);

  const { data: users = [], isLoading } = useListUsers();
  const createMutation = useCreateUser();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const botPad = Platform.OS === "web" ? 34 : insets.bottom + 84;

  const handleLogout = () => {
    Alert.alert("Sair", "Deseja sair da sua conta?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Sair", style: "destructive", onPress: async () => {
          await logout();
          router.replace("/login");
        },
      },
    ]);
  };

  const handleCreateUser = async () => {
    if (!form.name || !form.username || !form.password) { Alert.alert("Atenção", "Preencha os campos obrigatórios"); return; }
    try {
      await createMutation.mutateAsync({ data: { name: form.name, username: form.username, password: form.password, email: form.email || null, role: form.role } });
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      qc.invalidateQueries({ queryKey: getListUsersQueryKey() });
      setShowUserModal(false);
      setForm(emptyForm);
    } catch { Alert.alert("Erro", "Não foi possível criar o usuário"); }
  };

  const initials = user?.name.split(" ").slice(0, 2).map(n => n[0]).join("").toUpperCase() ?? "?";
  const isAdmin = user?.role === "admin";

  return (
    <>
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={{ paddingTop: topPad + 16, paddingBottom: botPad, paddingHorizontal: 20 }}
      >
        <Text style={[styles.title, { color: colors.foreground }]}>Perfil</Text>

        <View style={[styles.profileCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <Text style={[styles.name, { color: colors.foreground }]}>{user?.name}</Text>
          <Text style={[styles.username, { color: colors.mutedForeground }]}>@{user?.username}</Text>
          <View style={[styles.roleBadge, { backgroundColor: colors.primary }]}>
            <Text style={styles.roleText}>{isAdmin ? "Administrador" : "Contador"}</Text>
          </View>
        </View>

        {isAdmin && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Usuários ({users.length})</Text>
              <TouchableOpacity onPress={() => setShowUserModal(true)} style={[styles.addBtn, { backgroundColor: colors.primary }]} activeOpacity={0.8}>
                <Feather name="user-plus" size={16} color="#FFF" />
              </TouchableOpacity>
            </View>
            {isLoading && <ActivityIndicator color={colors.primary} />}
            {users.map(u => (
              <View key={u.id} style={[styles.userRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={[styles.userAvatar, { backgroundColor: colors.primary + "20" }]}>
                  <Text style={[styles.userAvatarText, { color: colors.primary }]}>{u.name.charAt(0).toUpperCase()}</Text>
                </View>
                <View style={styles.userInfo}>
                  <Text style={[styles.userName, { color: colors.foreground }]}>{u.name}</Text>
                  <Text style={[styles.userMeta, { color: colors.mutedForeground }]}>@{u.username}</Text>
                </View>
                <View style={[styles.userRoleBadge, { backgroundColor: colors.secondary }]}>
                  <Text style={[styles.userRoleText, { color: colors.primary }]}>{u.role === "admin" ? "Admin" : u.role === "accountant" ? "Contador" : "Cliente"}</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        <TouchableOpacity
          onPress={handleLogout}
          style={[styles.logoutBtn, { backgroundColor: colors.destructive + "12", borderColor: colors.destructive + "30" }]}
          activeOpacity={0.7}
        >
          <Feather name="log-out" size={18} color={colors.destructive} />
          <Text style={[styles.logoutText, { color: colors.destructive }]}>Sair</Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal visible={showUserModal} animationType="slide" presentationStyle="formSheet" onRequestClose={() => setShowUserModal(false)}>
        <View style={[styles.modal, { backgroundColor: colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Novo Usuário</Text>
            <TouchableOpacity onPress={() => { setShowUserModal(false); setForm(emptyForm); }} hitSlop={8}>
              <Feather name="x" size={22} color={colors.mutedForeground} />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.modalBody} contentContainerStyle={{ gap: 12, padding: 20 }}>
            <View>
              <Text style={[styles.label, { color: colors.mutedForeground }]}>Tipo de Conta</Text>
              <View style={styles.roleRow}>
                {([{ v: "client", l: "Cliente" }, { v: "accountant", l: "Contador" }] as { v: "client" | "accountant"; l: string }[]).map(r => (
                  <TouchableOpacity key={r.v} onPress={() => setForm(p => ({ ...p, role: r.v }))}
                    style={[styles.roleBtn, { backgroundColor: form.role === r.v ? colors.primary : colors.card, borderColor: form.role === r.v ? colors.primary : colors.border }]}>
                    <Text style={[styles.roleBtnText, { color: form.role === r.v ? "#FFF" : colors.foreground }]}>{r.l}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            {[
              { field: "name" as keyof UserForm, label: "Nome *" },
              { field: "username" as keyof UserForm, label: "Usuário *" },
              { field: "password" as keyof UserForm, label: "Senha *", secure: true },
              { field: "email" as keyof UserForm, label: "E-mail", keyboard: "email-address" as const },
            ].map(({ field, label, secure, keyboard }) => (
              <View key={field}>
                <Text style={[styles.label, { color: colors.mutedForeground }]}>{label}</Text>
                <TextInput
                  style={[styles.fieldInput, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.card }]}
                  value={form[field]}
                  onChangeText={v => setForm(p => ({ ...p, [field]: v }))}
                  placeholderTextColor={colors.mutedForeground}
                  secureTextEntry={secure}
                  keyboardType={keyboard ?? "default"}
                  autoCapitalize="none"
                />
              </View>
            ))}
            <TouchableOpacity onPress={handleCreateUser} style={[styles.saveBtn, { backgroundColor: colors.primary }]} disabled={createMutation.isPending} activeOpacity={0.8}>
              {createMutation.isPending ? <ActivityIndicator color="#FFF" /> : <Text style={styles.saveBtnText}>Criar Usuário</Text>}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  title: { fontSize: 22, fontFamily: "Inter_700Bold", marginBottom: 20 },
  profileCard: { borderRadius: 20, padding: 24, borderWidth: 1, alignItems: "center", gap: 8, marginBottom: 20 },
  avatar: { width: 80, height: 80, borderRadius: 40, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  avatarText: { color: "#FFF", fontSize: 28, fontFamily: "Inter_700Bold" },
  name: { fontSize: 20, fontFamily: "Inter_700Bold" },
  username: { fontSize: 14, fontFamily: "Inter_400Regular" },
  roleBadge: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 4, marginTop: 4 },
  roleText: { fontSize: 12, fontFamily: "Inter_500Medium", color: "#FFF" },
  section: { marginBottom: 20 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  sectionTitle: { fontSize: 16, fontFamily: "Inter_700Bold" },
  addBtn: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  userRow: { flexDirection: "row", alignItems: "center", borderRadius: 12, borderWidth: 1, padding: 12, marginBottom: 8, gap: 10 },
  userAvatar: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  userAvatarText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  userInfo: { flex: 1 },
  userName: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  userMeta: { fontSize: 12, fontFamily: "Inter_400Regular" },
  userRoleBadge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  userRoleText: { fontSize: 11, fontFamily: "Inter_500Medium" },
  logoutBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, borderRadius: 14, padding: 16, borderWidth: 1 },
  logoutText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  modal: { flex: 1 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 20, borderBottomWidth: 1 },
  modalTitle: { fontSize: 18, fontFamily: "Inter_700Bold" },
  modalBody: { flex: 1 },
  label: { fontSize: 12, fontFamily: "Inter_500Medium", marginBottom: 6 },
  fieldInput: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, fontFamily: "Inter_400Regular" },
  roleRow: { flexDirection: "row", gap: 8 },
  roleBtn: { flex: 1, borderRadius: 10, borderWidth: 1, paddingVertical: 10, alignItems: "center" },
  roleBtnText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  saveBtn: { borderRadius: 12, padding: 16, alignItems: "center", marginTop: 8 },
  saveBtnText: { color: "#FFF", fontSize: 15, fontFamily: "Inter_600SemiBold" },
});
