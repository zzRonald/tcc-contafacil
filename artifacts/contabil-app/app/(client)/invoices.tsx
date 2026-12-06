import React, { useState } from "react";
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
import { useGetClientDashboard } from "@workspace/api-client-react";
import { useColors } from "@/hooks/useColors";
import { InvoiceCard } from "@/components/InvoiceCard";

type FilterType = "all" | "entrada" | "saida" | "servico";

export default function ClientInvoices() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<FilterType>("all");

  const { data, isLoading, isError, refetch, isRefetching } = useGetClientDashboard();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const botPad = Platform.OS === "web" ? 34 : insets.bottom + 84;

  const allInvoices = data?.recentInvoices ?? [];
  const filtered = filter === "all" ? allInvoices : allInvoices.filter(i => i.type === filter);

  const filters: { label: string; value: FilterType }[] = [
    { label: "Todas", value: "all" },
    { label: "Entrada", value: "entrada" },
    { label: "Saída", value: "saida" },
    { label: "Serviço", value: "servico" },
  ];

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
      <Text style={[styles.title, { color: colors.foreground }]}>Notas Fiscais</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
        {filters.map(f => (
          <TouchableOpacity
            key={f.value}
            onPress={() => setFilter(f.value)}
            style={[styles.filterChip, { backgroundColor: filter === f.value ? colors.primary : colors.card, borderColor: filter === f.value ? colors.primary : colors.border }]}
            activeOpacity={0.7}
          >
            <Text style={[styles.filterText, { color: filter === f.value ? "#FFF" : colors.mutedForeground }]}>{f.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {filtered.length === 0 ? (
        <View style={[styles.empty, { borderColor: colors.border }]}>
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>Nenhuma NF encontrada</Text>
        </View>
      ) : (
        filtered.map(inv => <InvoiceCard key={inv.id} invoice={inv} />)
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 22, fontFamily: "Inter_700Bold", marginBottom: 16 },
  filterRow: { marginBottom: 16 },
  filterChip: { borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1 },
  filterText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  empty: { borderRadius: 16, borderWidth: 1, padding: 40, alignItems: "center" },
  emptyText: { fontSize: 14, fontFamily: "Inter_400Regular" },
});
