import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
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
import { useQueryClient } from "@tanstack/react-query";
import {
  useListCompanies,
  useCreateCompany,
  useUpdateCompany,
  getListCompaniesQueryKey,
} from "@workspace/api-client-react";
import { useColors } from "@/hooks/useColors";

interface CompanyForm { name: string; cnpj: string; sector: string; email: string; phone: string; }
const emptyForm: CompanyForm = { name: "", cnpj: "", sector: "", email: "", phone: "" };

export default function AccountantCompanies() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();

  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState<CompanyForm>(emptyForm);

  const { data: companies = [], isLoading, refetch, isRefetching } = useListCompanies();
  const createMutation = useCreateCompany();
  const updateMutation = useUpdateCompany();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const botPad = Platform.OS === "web" ? 34 : insets.bottom + 84;

  const handleCreate = async () => {
    if (!form.name.trim()) { Alert.alert("Atenção", "Nome é obrigatório"); return; }
    try {
      await createMutation.mutateAsync({ data: { name: form.name, cnpj: form.cnpj || null, sector: form.sector || null, email: form.email || null, phone: form.phone || null } });
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      qc.invalidateQueries({ queryKey: getListCompaniesQueryKey() });
      setShowModal(false);
      setForm(emptyForm);
    } catch {
      Alert.alert("Erro", "Não foi possível criar a empresa");
    }
  };

  const handleToggleStatus = async (id: number, current: string) => {
    const newStatus = current === "active" ? "inactive" : "active";
    await updateMutation.mutateAsync({ id, data: { status: newStatus } });
    qc.invalidateQueries({ queryKey: getListCompaniesQueryKey() });
  };

  if (isLoading) {
    return <View style={[styles.center, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary} size="large" /></View>;
  }

  return (
    <>
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={{ paddingTop: topPad + 16, paddingBottom: botPad, paddingHorizontal: 20 }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />}
      >
        <View style={styles.pageHeader}>
          <Text style={[styles.title, { color: colors.foreground }]}>Empresas</Text>
          <TouchableOpacity
            onPress={() => setShowModal(true)}
            style={[styles.addBtn, { backgroundColor: colors.primary }]}
            activeOpacity={0.8}
          >
            <Feather name="plus" size={20} color="#FFF" />
          </TouchableOpacity>
        </View>

        {companies.length === 0 ? (
          <View style={[styles.empty, { borderColor: colors.border }]}>
            <Feather name="briefcase" size={40} color={colors.mutedForeground} />
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>Nenhuma empresa cadastrada</Text>
            <TouchableOpacity onPress={() => setShowModal(true)} style={[styles.emptyBtn, { backgroundColor: colors.primary }]}>
              <Text style={styles.emptyBtnText}>Adicionar Empresa</Text>
            </TouchableOpacity>
          </View>
        ) : (
          companies.map(c => (
            <View key={c.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.cardTop}>
                <View style={[styles.companyIcon, { backgroundColor: colors.primary + "18" }]}>
                  <Feather name="briefcase" size={18} color={colors.primary} />
                </View>
                <View style={styles.cardInfo}>
                  <Text style={[styles.cardName, { color: colors.foreground }]}>{c.name}</Text>
                  {c.cnpj && <Text style={[styles.cardMeta, { color: colors.mutedForeground }]}>CNPJ: {c.cnpj}</Text>}
                  {c.sector && <Text style={[styles.cardMeta, { color: colors.mutedForeground }]}>{c.sector}</Text>}
                </View>
                <TouchableOpacity
                  onPress={() => handleToggleStatus(c.id, c.status)}
                  style={[styles.statusBadge, { backgroundColor: c.status === "active" ? colors.accent + "18" : colors.destructive + "18" }]}
                  hitSlop={8}
                >
                  <Text style={[styles.statusText, { color: c.status === "active" ? colors.accent : colors.destructive }]}>
                    {c.status === "active" ? "Ativa" : "Inativa"}
                  </Text>
                </TouchableOpacity>
              </View>
              {(c.email || c.phone) && (
                <View style={[styles.cardFooter, { borderTopColor: colors.border }]}>
                  {c.email && <Text style={[styles.cardContact, { color: colors.mutedForeground }]}><Feather name="mail" size={11} /> {c.email}</Text>}
                  {c.phone && <Text style={[styles.cardContact, { color: colors.mutedForeground }]}><Feather name="phone" size={11} /> {c.phone}</Text>}
                </View>
              )}
            </View>
          ))
        )}
      </ScrollView>

      <Modal visible={showModal} animationType="slide" presentationStyle="formSheet" onRequestClose={() => setShowModal(false)}>
        <View style={[styles.modal, { backgroundColor: colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Nova Empresa</Text>
            <TouchableOpacity onPress={() => { setShowModal(false); setForm(emptyForm); }} hitSlop={8}>
              <Feather name="x" size={22} color={colors.mutedForeground} />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.modalBody} contentContainerStyle={{ gap: 12, padding: 20 }}>
            {(["name", "cnpj", "sector", "email", "phone"] as (keyof CompanyForm)[]).map(field => (
              <View key={field}>
                <Text style={[styles.label, { color: colors.mutedForeground }]}>
                  {field === "name" ? "Nome *" : field === "cnpj" ? "CNPJ" : field === "sector" ? "Setor" : field === "email" ? "E-mail" : "Telefone"}
                </Text>
                <TextInput
                  style={[styles.fieldInput, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.card }]}
                  value={form[field]}
                  onChangeText={v => setForm(p => ({ ...p, [field]: v }))}
                  placeholderTextColor={colors.mutedForeground}
                  placeholder={field === "name" ? "Nome da empresa" : ""}
                  keyboardType={field === "email" ? "email-address" : "default"}
                />
              </View>
            ))}
            <TouchableOpacity
              onPress={handleCreate}
              style={[styles.saveBtn, { backgroundColor: colors.primary }]}
              disabled={createMutation.isPending}
              activeOpacity={0.8}
            >
              {createMutation.isPending
                ? <ActivityIndicator color="#FFF" />
                : <Text style={styles.saveBtnText}>Salvar</Text>}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  pageHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  title: { fontSize: 22, fontFamily: "Inter_700Bold" },
  addBtn: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  card: { borderRadius: 16, borderWidth: 1, marginBottom: 10, overflow: "hidden" },
  cardTop: { flexDirection: "row", alignItems: "center", padding: 14, gap: 12 },
  companyIcon: { width: 40, height: 40, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  cardInfo: { flex: 1 },
  cardName: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  cardMeta: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  statusBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  statusText: { fontSize: 11, fontFamily: "Inter_500Medium" },
  cardFooter: { flexDirection: "row", gap: 16, borderTopWidth: 1, paddingHorizontal: 14, paddingVertical: 10 },
  cardContact: { fontSize: 11, fontFamily: "Inter_400Regular" },
  empty: { borderRadius: 20, borderWidth: 1, borderStyle: "dashed", padding: 40, alignItems: "center", gap: 12, marginTop: 40 },
  emptyText: { fontSize: 14, fontFamily: "Inter_400Regular" },
  emptyBtn: { borderRadius: 12, paddingHorizontal: 20, paddingVertical: 10 },
  emptyBtnText: { color: "#FFF", fontSize: 14, fontFamily: "Inter_600SemiBold" },
  modal: { flex: 1 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 20, borderBottomWidth: 1 },
  modalTitle: { fontSize: 18, fontFamily: "Inter_700Bold" },
  modalBody: { flex: 1 },
  label: { fontSize: 12, fontFamily: "Inter_500Medium", marginBottom: 6 },
  fieldInput: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, fontFamily: "Inter_400Regular" },
  saveBtn: { borderRadius: 12, padding: 16, alignItems: "center", marginTop: 8 },
  saveBtnText: { color: "#FFF", fontSize: 15, fontFamily: "Inter_600SemiBold" },
});
