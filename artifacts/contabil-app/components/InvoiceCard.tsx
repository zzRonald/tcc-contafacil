import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";

interface Invoice {
  id: number;
  number: string;
  description: string;
  value: number;
  date: string;
  type: "entrada" | "saida" | "servico";
  status: "emitida" | "cancelada" | "pendente";
  recipient?: string | null;
}

interface InvoiceCardProps {
  invoice: Invoice;
  onPress?: () => void;
}

const typeLabel = { entrada: "Entrada", saida: "Saída", servico: "Serviço" };
const statusLabel = { emitida: "Emitida", cancelada: "Cancelada", pendente: "Pendente" };

export function InvoiceCard({ invoice, onPress }: InvoiceCardProps) {
  const colors = useColors();

  const typeColor = invoice.type === "entrada" ? colors.success : invoice.type === "saida" ? colors.destructive : colors.primary;
  const statusColor = invoice.status === "emitida" ? colors.success : invoice.status === "cancelada" ? colors.destructive : colors.warning;
  const valueSign = invoice.type === "entrada" ? "+" : invoice.type === "saida" ? "-" : "";

  return (
    <TouchableOpacity onPress={onPress} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]} activeOpacity={0.7}>
      <View style={styles.left}>
        <View style={[styles.typeIcon, { backgroundColor: typeColor + "18" }]}>
          <Feather
            name={invoice.type === "entrada" ? "arrow-down-left" : invoice.type === "saida" ? "arrow-up-right" : "file-text"}
            size={18} color={typeColor}
          />
        </View>
        <View style={styles.info}>
          <Text style={[styles.number, { color: colors.foreground }]}>NF {invoice.number}</Text>
          <Text style={[styles.desc, { color: colors.mutedForeground }]} numberOfLines={1}>{invoice.description}</Text>
          <Text style={[styles.date, { color: colors.mutedForeground }]}>{invoice.date}</Text>
        </View>
      </View>
      <View style={styles.right}>
        <Text style={[styles.value, { color: typeColor }]}>
          {valueSign}R$ {invoice.value.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
        </Text>
        <View style={[styles.statusBadge, { backgroundColor: statusColor + "18" }]}>
          <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel[invoice.status]}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  left: { flexDirection: "row", alignItems: "center", flex: 1, gap: 12 },
  typeIcon: { width: 40, height: 40, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  info: { flex: 1 },
  number: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  desc: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  date: { fontSize: 11, fontFamily: "Inter_400Regular", marginTop: 2 },
  right: { alignItems: "flex-end", gap: 6 },
  value: { fontSize: 14, fontFamily: "Inter_700Bold" },
  statusBadge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  statusText: { fontSize: 10, fontFamily: "Inter_500Medium" },
});
