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
  useListEmployees,
  useCreateEmployee,
  useUpdateEmployee,
  getListEmployeesQueryKey,
} from "@workspace/api-client-react";
import { useColors } from "@/hooks/useColors";
import { EmployeeCard } from "@/components/EmployeeCard";

interface EmpForm { name: string; position: string; department: string; salary: string; startDate: string; cpf: string; email: string; phone: string; }
const emptyForm: EmpForm = { name: "", position: "", department: "", salary: "", startDate: new Date().toISOString().slice(0, 10), cpf: "", email: "", phone: "" };

export default function AccountantEmployees() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();

  const [selectedCompanyId, setSelectedCompanyId] = useState<number | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState<EmpForm>(emptyForm);

  const { data: companies = [] } = useListCompanies();
  const companyId = selectedCompanyId ?? companies[0]?.id ?? 0;

  const { data: employees = [], isLoading, refetch, isRefetching } = useListEmployees(companyId, {
    query: { queryKey: getListEmployeesQueryKey(companyId), enabled: companyId > 0 },
  });
  const createMutation = useCreateEmployee();
  const updateMutation = useUpdateEmployee();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const botPad = Platform.OS === "web" ? 34 : insets.bottom + 84;

  const handleCreate = async () => {
    if (!form.name.trim() || !form.position.trim() || !form.salary) { Alert.alert("Atenção", "Preencha os campos obrigatórios"); return; }
    try {
      await createMutation.mutateAsync({
        companyId,
        data: { name: form.name, position: form.position, department: form.department || null, salary: parseFloat(form.salary), startDate: form.startDate, cpf: form.cpf || null, email: form.email || null, phone: form.phone || null },
      });
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      qc.invalidateQueries({ queryKey: getListEmployeesQueryKey(companyId) });
      setShowModal(false);
      setForm(emptyForm);
    } catch { Alert.alert("Erro", "Não foi possível adicionar o funcionário"); }
  };

  const handleFire = (empId: number, name: string) => {
    Alert.alert("Demitir", `Confirma a demissão de ${name}?`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Demitir", style: "destructive", onPress: async () => {
          await updateMutation.mutateAsync({ companyId, employeeId: empId, data: { status: "fired", endDate: new Date().toISOString().slice(0, 10) } });
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          qc.invalidateQueries({ queryKey: getListEmployeesQueryKey(companyId) });
        },
      },
    ]);
  };

  return (
    <>
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={{ paddingTop: topPad + 16, paddingBottom: botPad, paddingHorizontal: 20 }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />}
      >
        <View style={styles.pageHeader}>
          <Text style={[styles.title, { color: colors.foreground }]}>Funcionários</Text>
          {companyId > 0 && (
            <TouchableOpacity onPress={() => setShowModal(true)} style={[styles.addBtn, { backgroundColor: colors.primary }]} activeOpacity={0.8}>
              <Feather name="user-plus" size={18} color="#FFF" />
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

        {companies.length === 0 && (
          <View style={[styles.empty, { borderColor: colors.border }]}>
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>Cadastre uma empresa primeiro</Text>
          </View>
        )}

        {companyId > 0 && isLoading && <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />}

        {companyId > 0 && !isLoading && employees.length === 0 && (
          <View style={[styles.empty, { borderColor: colors.border }]}>
            <Feather name="users" size={36} color={colors.mutedForeground} />
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>Nenhum funcionário cadastrado</Text>
          </View>
        )}

        {employees.map(emp => (
          <EmployeeCard
            key={emp.id}
            employee={{ ...emp, salary: Number(emp.salary) }}
            showActions
            onFire={() => handleFire(emp.id, emp.name)}
          />
        ))}
      </ScrollView>

      <Modal visible={showModal} animationType="slide" presentationStyle="formSheet" onRequestClose={() => setShowModal(false)}>
        <View style={[styles.modal, { backgroundColor: colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Contratar Funcionário</Text>
            <TouchableOpacity onPress={() => { setShowModal(false); setForm(emptyForm); }} hitSlop={8}>
              <Feather name="x" size={22} color={colors.mutedForeground} />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.modalBody} contentContainerStyle={{ gap: 12, padding: 20 }}>
            {[
              { field: "name" as keyof EmpForm, label: "Nome *" },
              { field: "position" as keyof EmpForm, label: "Cargo *" },
              { field: "department" as keyof EmpForm, label: "Departamento" },
              { field: "salary" as keyof EmpForm, label: "Salário (R$) *", keyboard: "numeric" as const },
              { field: "startDate" as keyof EmpForm, label: "Data de Admissão *" },
              { field: "cpf" as keyof EmpForm, label: "CPF" },
              { field: "email" as keyof EmpForm, label: "E-mail", keyboard: "email-address" as const },
              { field: "phone" as keyof EmpForm, label: "Telefone", keyboard: "phone-pad" as const },
            ].map(({ field, label, keyboard }) => (
              <View key={field}>
                <Text style={[styles.label, { color: colors.mutedForeground }]}>{label}</Text>
                <TextInput
                  style={[styles.fieldInput, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.card }]}
                  value={form[field]}
                  onChangeText={v => setForm(p => ({ ...p, [field]: v }))}
                  placeholderTextColor={colors.mutedForeground}
                  keyboardType={keyboard ?? "default"}
                />
              </View>
            ))}
            <TouchableOpacity onPress={handleCreate} style={[styles.saveBtn, { backgroundColor: colors.primary }]} disabled={createMutation.isPending} activeOpacity={0.8}>
              {createMutation.isPending ? <ActivityIndicator color="#FFF" /> : <Text style={styles.saveBtnText}>Contratar</Text>}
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
  saveBtn: { borderRadius: 12, padding: 16, alignItems: "center", marginTop: 8 },
  saveBtnText: { color: "#FFF", fontSize: 15, fontFamily: "Inter_600SemiBold" },
});
