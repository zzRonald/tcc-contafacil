import React from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useGetClientDashboard } from "@workspace/api-client-react";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/context/AuthContext";
import { StatCard } from "@/components/StatCard";
import { InvoiceCard } from "@/components/InvoiceCard";

const MONTHS = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];

export default function ClientDashboard() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const { data, isLoading, isError, refetch, isRefetching } = useGetClientDashboard();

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
        <Text style={[styles.errorText, { color: colors.destructive }]}>
          Erro ao carregar dados. Verifique se há uma empresa vinculada à sua conta.
        </Text>
      </View>
    );
  }

  const fin = data.currentMonthFinancial;
  const monthName = fin ? MONTHS[fin.month - 1] : null;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={{ paddingTop: topPad + 16, paddingBottom: botPad, paddingHorizontal: 20 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />}
    >
      <View style={styles.header}>
        <View>
          <Text style={[styles.greeting, { color: colors.mutedForeground }]}>Olá,</Text>
          <Text style={[styles.companyName, { color: colors.foreground }]}>{data.company.name}</Text>
        </View>
        {data.company.sector ? (
          <View style={[styles.sectorBadge, { backgroundColor: colors.secondary }]}>
            <Text style={[styles.sectorText, { color: colors.primary }]}>{data.company.sector}</Text>
          </View>
        ) : null}
      </View>

      {fin && (
        <View style={[styles.profitCard, { backgroundColor: colors.primary }]}>
          <Text style={styles.profitLabel}>{monthName} {fin.year} · Resultado</Text>
          <Text style={[styles.profitValue, { color: fin.profit >= 0 ? "#6EE7B7" : "#FCA5A5" }]}>
            R$ {fin.profit.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
          </Text>
          <View style={styles.profitRow}>
            <View style={styles.profitItem}>
              <Text style={styles.profitItemLabel}>Receita</Text>
              <Text style={styles.profitItemValue}>R$ {fin.revenue.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</Text>
            </View>
            <View style={styles.profitItem}>
              <Text style={styles.profitItemLabel}>Despesas</Text>
              <Text style={styles.profitItemValue}>R$ {fin.expenses.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</Text>
            </View>
            <View style={styles.profitItem}>
              <Text style={styles.profitItemLabel}>Impostos</Text>
              <Text style={styles.profitItemValue}>R$ {fin.taxes.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</Text>
            </View>
          </View>
        </View>
      )}

      {!fin && (
        <View style={[styles.noDataCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.noDataText, { color: colors.mutedForeground }]}>
            Nenhum dado financeiro disponível para o mês atual.
          </Text>
        </View>
      )}

      <View style={styles.statsRow}>
        <StatCard title="Funcionários Ativos" value={String(data.activeEmployees)} icon="users" color={colors.primary} subtitle={`de ${data.totalEmployees} total`} />
        <StatCard title="NFs este Mês" value={String(data.totalInvoicesThisMonth)} icon="file-text" color={colors.accent} />
      </View>

      {data.upcomingVacations.length > 0 && (
        <View style={[styles.vacCard, { backgroundColor: colors.warning + "18", borderColor: colors.warning + "40" }]}>
          <Text style={[styles.sectionTitle, { color: colors.warning }]}>Férias Agendadas</Text>
          {data.upcomingVacations.map(v => (
            <Text key={v.id} style={[styles.vacItem, { color: colors.foreground }]}>
              • {v.employeeName}: {v.startDate} → {v.endDate}
            </Text>
          ))}
        </View>
      )}

      {data.recentInvoices.length > 0 && (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Últimas NFs</Text>
          {data.recentInvoices.map(inv => (
            <InvoiceCard key={inv.id} invoice={inv} />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  errorText: { textAlign: "center", fontFamily: "Inter_400Regular", fontSize: 14 },
  header: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 20 },
  greeting: { fontSize: 13, fontFamily: "Inter_400Regular" },
  companyName: { fontSize: 22, fontFamily: "Inter_700Bold", marginTop: 2 },
  sectorBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, marginTop: 6 },
  sectorText: { fontSize: 12, fontFamily: "Inter_500Medium" },
  profitCard: { borderRadius: 20, padding: 20, marginBottom: 16, gap: 6 },
  profitLabel: { fontSize: 13, color: "rgba(255,255,255,0.7)", fontFamily: "Inter_400Regular" },
  profitValue: { fontSize: 36, fontFamily: "Inter_700Bold" },
  profitRow: { flexDirection: "row", marginTop: 8, gap: 16 },
  profitItem: { flex: 1 },
  profitItemLabel: { fontSize: 11, color: "rgba(255,255,255,0.6)", fontFamily: "Inter_400Regular" },
  profitItemValue: { fontSize: 13, color: "#FFF", fontFamily: "Inter_600SemiBold", marginTop: 2 },
  noDataCard: { borderRadius: 16, padding: 20, borderWidth: 1, marginBottom: 16, alignItems: "center" },
  noDataText: { fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center" },
  statsRow: { flexDirection: "row", gap: 12, marginBottom: 16 },
  vacCard: { borderRadius: 16, padding: 16, borderWidth: 1, marginBottom: 16, gap: 6 },
  section: { marginBottom: 16 },
  sectionTitle: { fontSize: 16, fontFamily: "Inter_700Bold", marginBottom: 12 },
  vacItem: { fontSize: 13, fontFamily: "Inter_400Regular" },
});
