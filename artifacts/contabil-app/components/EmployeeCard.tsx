import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";

interface Employee {
  id: number;
  name: string;
  position: string;
  department?: string | null;
  salary: number;
  status: "active" | "fired" | "vacation" | "leave";
  startDate: string;
}

interface EmployeeCardProps {
  employee: Employee;
  onPress?: () => void;
  onFire?: () => void;
  showActions?: boolean;
}

const statusLabel = { active: "Ativo", fired: "Demitido", vacation: "Férias", leave: "Licença" };
const statusColor = { active: "#10B981", fired: "#EF4444", vacation: "#F59E0B", leave: "#6366F1" };

export function EmployeeCard({ employee, onPress, onFire, showActions }: EmployeeCardProps) {
  const colors = useColors();
  const sc = statusColor[employee.status];
  const initials = employee.name.split(" ").slice(0, 2).map(n => n[0]).join("").toUpperCase();

  return (
    <TouchableOpacity onPress={onPress} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]} activeOpacity={0.7}>
      <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
        <Text style={styles.avatarText}>{initials}</Text>
      </View>
      <View style={styles.info}>
        <Text style={[styles.name, { color: colors.foreground }]}>{employee.name}</Text>
        <Text style={[styles.position, { color: colors.mutedForeground }]}>{employee.position}{employee.department ? ` · ${employee.department}` : ""}</Text>
        <Text style={[styles.salary, { color: colors.foreground }]}>
          R$ {employee.salary.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
        </Text>
      </View>
      <View style={styles.right}>
        <View style={[styles.statusBadge, { backgroundColor: sc + "18" }]}>
          <Text style={[styles.statusText, { color: sc }]}>{statusLabel[employee.status]}</Text>
        </View>
        {showActions && employee.status === "active" && onFire && (
          <TouchableOpacity onPress={onFire} style={[styles.fireBtn, { backgroundColor: colors.destructive + "18" }]} hitSlop={8}>
            <Feather name="user-x" size={16} color={colors.destructive} />
          </TouchableOpacity>
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14, padding: 14, borderWidth: 1,
    flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 8,
  },
  avatar: {
    width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center",
  },
  avatarText: { color: "#FFF", fontSize: 15, fontFamily: "Inter_600SemiBold" },
  info: { flex: 1 },
  name: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  position: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  salary: { fontSize: 12, fontFamily: "Inter_500Medium", marginTop: 4 },
  right: { alignItems: "flex-end", gap: 8 },
  statusBadge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  statusText: { fontSize: 10, fontFamily: "Inter_500Medium" },
  fireBtn: { borderRadius: 8, padding: 6 },
});
