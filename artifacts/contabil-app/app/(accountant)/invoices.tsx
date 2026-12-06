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
  useListInvoices,
  useCreateInvoice,
  getListInvoicesQueryKey,
} from "@workspace/api-client-react";
import { useColors } from "@/hooks/useColors";
import { InvoiceCard } from "@/components/InvoiceCard";

type InvoiceType = "entrada" | "saida" | "servico";

interface InvForm { number: string; description: string; value: string; date: string; type: InvoiceType; recipient: string; notes: string; }
const emptyForm: InvForm = { number: "", description: "", value: "", date: new Date().toISOString().slice(0, 10), type: "entrada", recipient: "", notes: "" };

export default function AccountantInvoices() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();

  const [selectedCompanyId, setSelectedCompanyId] = useState<number | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState<InvForm>(emptyForm);

  const { data: companies = [] } = useListCompanies();
  const companyId = selectedCompanyId ?? companies[0]?.id ?? 0;

  const { data: invoices = [], isLoading, refetch, isRefetching } = useListInvoices(companyId, {
    query: { queryKey: getListInvoicesQueryKey(companyId), enabled: companyId > 0 },
  });
  const createMutation = useCreateInvoice();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const botPad = Platform.OS === "web" ? 34 : insets.bottom + 84;

  const handleCreate = async () => {
    if (!form.number.trim() || !form.description.trim() || !form.value) { Alert.alert("Atenção", "Preencha os campos obrigatórios"); return; }
    try {
      await createMutation.mutateAsync({
        companyId,
        data: { number: form.number, description: form.description, value: parseFloat(form.value), date: form.date, type: form.type, status: "emitida", recipient: form.recipient || null, notes: form.notes || null },
      });
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      qc.invalidateQueries({ queryKey: getListInvoicesQueryKey(companyId) });
      setShowModal(false);
      setForm(emptyForm);
    } catch { Alert.alert("Erro", "Não foi possível emitir a NF"); }
  };

  const typeOptions: { value: InvoiceType; label: string }[] = [
    { value: "entrada", label: "Entrada" },
    { value: "saida", label: "Saída" },
    { value: "servico", label: "Serviço" },
  ];

  return (
    <>
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={{ paddingTop: topPad + 16, paddingBottom: botPad, paddingHorizontal: 20 }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />}
      >
        <View style={styles.pageHeader}>
          <Text style={[styles.title, { color: colors.foreground }]}>Notas Fiscais</Text>
          {companyId > 0 && (
            <TouchableOpacity onPress={() => setShowModal(true)} style={[styles.addBtn, { backgroundColor: colors.primary }]} activeOpacity={0.8}>
              <Feather name="plus" size={20} color="#FFF" />
            </TouchableOpacity>
          )}
        </View>

        {companies.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.companiesRow} contentContainerStyle={{ gap: 8 }}>
            {companies.map(c => (
              <TouchableOpacity
                key={c.id}
                onPress={() => setSelectedCompanyId(c.id)}
                style={[styles.companyChip, {
                  backgroundColor: (selectedCompanyId ?? companies[0]?.id) === c.id ? colors.primary : colors.card,
                  borderColor: (selectedCompanyId ?? companies[0]?.id) === c.id ? colors.primary : colors.border,
                }]}
              >
                <Text style={[styles.companyChipText, { color: (selectedCompanyId ?? companies[0]?.id) === c.id ? "#FFF" : colors.foreground }]}>{c.name}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {companyId > 0 && isLoading && <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />}

        {companyId > 0 && !isLoading && invoices.length === 0 && (
          <View style={[styles.empty, { borderColor: colors.border }]}>
            <Feather name="file-text" size={36} color={colors.mutedForeground} />
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>Nenhuma NF emitida</Text>
          </View>
        )}

        {invoices.map(inv => <InvoiceCard key={inv.id} invoice={{ ...inv, value: Number(inv.value) }} />)}
      </ScrollView>

      <Modal visible={showModal} animationType="slide" presentationStyle="formSheet" onRequestClose={() => setShowModal(false)}>
        <View style={[styles.modal, { backgroundColor: colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Emitir NF</Text>
            <TouchableOpacity onPress={() => { setShowModal(false); setForm(emptyForm); }} hitSlop={8}>
              <Feather name="x" size={22} color={colors.mutedForeground} />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.modalBody} contentContainerStyle={{ gap: 12, padding: 20 }}>
            <View>
              <Text style={[styles.label, { color: colors.mutedForeground }]}>Tipo</Text>
              <View style={styles.typeRow}>
                {typeOptions.map(t => (
                  <TouchableOpacity
                    key={t.value}
                    onPress={() => setForm(p => ({ ...p, type: t.value }))}
                    style={[styles.typeBtn, { backgroundColor: form.type === t.value ? colors.primary : colors.card, borderColor: form.type === t.value ? colors.primary : colors.border }]}
                  >
                    <Text style={[styles.typeBtnText, { color: form.type === t.value ? "#FFF" : colors.foreground }]}>{t.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            {[
              { field: "number" as keyof InvForm, label: "Número *" },
              { field: "description" as keyof InvForm, label: "Descrição *" },
              { field: "value" as keyof InvForm, label: "Valor (R$) *", keyboard: "numeric" as const },
              { field: "date" as keyof InvForm, label: "Data *" },
              { field: "recipient" as keyof InvForm, label: "Destinatário" },
              { field: "notes" as keyof InvForm, label: "Observações" },
            ].map(({ field, label, keyboard }) => (
              <View key={field}>
                <Text style={[styles.label, { color: colors.mutedForeground }]}>{label}</Text>
                <TextInput
                  style={[styles.fieldInput, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.card }]}
                  value={form[field]}
                  onChangeText={v => setForm(p => ({ ...p, [field]: v }))}
                  placeholderTextColor={colors.mutedForeground}
                  keyboardType={keyboard ?? "default"}
                  multiline={field === "notes"}
                />
              </View>
            ))}
            <TouchableOpacity onPress={handleCreate} style={[styles.saveBtn, { backgroundColor: colors.primary }]} disabled={createMutation.isPending} activeOpacity={0.8}>
              {createMutation.isPending ? <ActivityIndicator color="#FFF" /> : <Text style={styles.saveBtnText}>Emitir NF</Text>}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  pageHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  title: { fontSize: 22, fontFamily: "Inter_700Bold" },
  addBtn: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  companiesRow: { marginBottom: 16 },
  companyChip: { borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1 },
  companyChipText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  empty: { borderRadius: 20, borderWidth: 1, borderStyle: "dashed", padding: 40, alignItems: "center", gap: 12, marginTop: 20 },
  emptyText: { fontSize: 14, fontFamily: "Inter_400Regular" },
  modal: { flex: 1 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 20, borderBottomWidth: 1 },
  modalTitle: { fontSize: 18, fontFamily: "Inter_700Bold" },
  modalBody: { flex: 1 },
  label: { fontSize: 12, fontFamily: "Inter_500Medium", marginBottom: 6 },
  fieldInput: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, fontFamily: "Inter_400Regular" },
  typeRow: { flexDirection: "row", gap: 8 },
  typeBtn: { flex: 1, borderRadius: 10, borderWidth: 1, paddingVertical: 10, alignItems: "center" },
  typeBtnText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  saveBtn: { borderRadius: 12, padding: 16, alignItems: "center", marginTop: 8 },
  saveBtnText: { color: "#FFF", fontSize: 15, fontFamily: "Inter_600SemiBold" },
});
