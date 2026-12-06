import React from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useGetAccountantDashboard } from "@workspace/api-client-react";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/context/AuthContext";
import { StatCard } from "@/components/StatCard";
import { InvoiceCard } from "@/components/InvoiceCard";

export default function AccountantDashboard() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const { data, isLoading, isError, refetch, isRefetching } = useGetAccountantDashboard();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const botPad = Platform.OS === "web" ? 34 : insets.bottom + 84;

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  if (isError || !data) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={[styles.errorText, { color: colors.destructive }]}>Erro ao carregar dashboard</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={{ paddingTop: topPad + 16, paddingBottom: botPad, paddingHorizontal: 20 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />}
    >
      <View style={styles.header}>
        <View>
          <Text style={[styles.greeting, { color: colors.mutedForeground }]}>Olá, Contador</Text>
          <Text style={[styles.userName, { color: colors.foreground }]}>{user?.name}</Text>
        </View>
        <View style={[styles.roleBadge, { backgroundColor: colors.primary }]}>
          <Feather name="shield" size={12} color="#FFF" />
          <Text style={styles.roleText}>{user?.role === "admin" ? "Admin" : "Contador"}</Text>
        </View>
      </View>

      <View style={styles.statsGrid}>
        <View style={styles.statsRow}>
          <StatCard title="Empresas Ativas" value={String(data.activeCompanies)} icon="briefcase" color={colors.primary} subtitle={`de ${data.totalCompanies} total`} />
          <StatCard title="Funcionários" value={String(data.totalEmployeesManaged)} icon="users" color={colors.accent} />
        </View>
        <StatCard title="NFs este Mês" value={String(data.totalInvoicesThisMonth)} icon="file-text" color={colors.warning} />
      </View>

      {data.pendingVacations.length > 0 && (
        <View style={[styles.alertCard, { backgroundColor: colors.warning + "12", borderColor: colors.warning + "40" }]}>
          <View style={styles.alertHeader}>
            <Feather name="calendar" size={16} color={colors.warning} />
            <Text style={[styles.alertTitle, { color: colors.warning }]}>Férias Pendentes ({data.pendingVacations.length})</Text>
          </View>
          {data.pendingVacations.slice(0, 3).map(v => (
            <Text key={v.id} style={[styles.alertItem, { color: colors.foreground }]}>
              • {v.employeeName}: {v.startDate} → {v.endDate}
            </Text>
          ))}
        </View>
      )}

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Empresas</Text>
          <TouchableOpacity onPress={() => router.push("/(accountant)/companies")} hitSlop={8}>
            <Text style={[styles.seeAll, { color: colors.primary }]}>Ver todas</Text>
          </TouchableOpacity>
        </View>
        {data.companies.slice(0, 3).map(c => (
          <View key={c.id} style={[styles.companyRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.companyIcon, { backgroundColor: colors.primary + "18" }]}>
              <Feather name="briefcase" size={16} color={colors.primary} />
            </View>
            <View style={styles.companyInfo}>
              <Text style={[styles.companyName, { color: colors.foreground }]}>{c.name}</Text>
              <Text style={[styles.companyMeta, { color: colors.mutedForeground }]}>
                {c.employeeCount} func. {c.sector ? `· ${c.sector}` : ""}
              </Text>
            </View>
            {c.lastMonthProfit != null && (
              <Text style={[styles.profit, { color: c.lastMonthProfit >= 0 ? colors.accent : colors.destructive }]}>
                R$ {c.lastMonthProfit.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              </Text>
            )}
          </View>
        ))}
      </View>

      {data.recentInvoices.length > 0 && (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Últimas NFs</Text>
          {data.recentInvoices.map(inv => <InvoiceCard key={inv.id} invoice={inv} />)}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  errorText: { fontFamily: "Inter_400Regular", fontSize: 14 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 },
  greeting: { fontSize: 13, fontFamily: "Inter_400Regular" },
  userName: { fontSize: 22, fontFamily: "Inter_700Bold", marginTop: 2 },
  roleBadge: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  roleText: { color: "#FFF", fontSize: 11, fontFamily: "Inter_600SemiBold" },
  statsGrid: { gap: 12, marginBottom: 16 },
  statsRow: { flexDirection: "row", gap: 12 },
  alertCard: { borderRadius: 16, padding: 16, borderWidth: 1, marginBottom: 16, gap: 6 },
  alertHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  alertTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  alertItem: { fontSize: 13, fontFamily: "Inter_400Regular" },
  section: { marginBottom: 16 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  sectionTitle: { fontSize: 16, fontFamily: "Inter_700Bold" },
  seeAll: { fontSize: 13, fontFamily: "Inter_500Medium" },
  companyRow: {
    flexDirection: "row", alignItems: "center", borderRadius: 14,
    padding: 14, borderWidth: 1, marginBottom: 8, gap: 12,
  },
  companyIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  companyInfo: { flex: 1 },
  companyName: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  companyMeta: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  profit: { fontSize: 13, fontFamily: "Inter_700Bold" },
});
