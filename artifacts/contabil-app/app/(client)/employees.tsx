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
import { EmployeeCard } from "@/components/EmployeeCard";
import { StatCard } from "@/components/StatCard";

export default function ClientEmployees() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { data, isLoading, refetch, isRefetching } = useGetClientDashboard();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const botPad = Platform.OS === "web" ? 34 : insets.bottom + 84;

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={{ paddingTop: topPad + 16, paddingBottom: botPad, paddingHorizontal: 20 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />}
    >
      <Text style={[styles.title, { color: colors.foreground }]}>Funcionários</Text>

      <View style={styles.statsRow}>
        <StatCard title="Total" value={String(data?.totalEmployees ?? 0)} icon="users" color={colors.primary} />
        <StatCard title="Ativos" value={String(data?.activeEmployees ?? 0)} icon="user-check" color={colors.accent} />
      </View>

      {data?.upcomingVacations && data.upcomingVacations.length > 0 && (
        <View style={[styles.vacSection, { backgroundColor: colors.warning + "12", borderColor: colors.warning + "40" }]}>
          <Text style={[styles.sectionTitle, { color: colors.warning }]}>Próximas Férias</Text>
          {data.upcomingVacations.map(v => (
            <Text key={v.id} style={[styles.vacItem, { color: colors.foreground }]}>
              • {v.employeeName}: {v.startDate} → {v.endDate}
            </Text>
          ))}
        </View>
      )}

      <Text style={[styles.sectionTitle, { color: colors.foreground, marginBottom: 12 }]}>Equipe</Text>

      {(!data || data.totalEmployees === 0) ? (
        <View style={[styles.empty, { borderColor: colors.border }]}>
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>Nenhum funcionário cadastrado</Text>
        </View>
      ) : (
        <View style={[styles.placeholder, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.placeholderText, { color: colors.mutedForeground }]}>
            Há {data.totalEmployees} funcionário(s) na empresa.{"\n"}Contate seu contador para mais detalhes.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 22, fontFamily: "Inter_700Bold", marginBottom: 16 },
  statsRow: { flexDirection: "row", gap: 12, marginBottom: 16 },
  sectionTitle: { fontSize: 16, fontFamily: "Inter_700Bold" },
  vacSection: { borderRadius: 16, padding: 16, borderWidth: 1, marginBottom: 16, gap: 6 },
  vacItem: { fontSize: 13, fontFamily: "Inter_400Regular" },
  empty: { borderRadius: 16, borderWidth: 1, padding: 40, alignItems: "center" },
  emptyText: { fontSize: 14, fontFamily: "Inter_400Regular" },
  placeholder: { borderRadius: 16, borderWidth: 1, padding: 20 },
  placeholderText: { fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 22 },
});
