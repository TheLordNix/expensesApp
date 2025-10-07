// src/screens/HomeScreen.tsx
import React, { useState, useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  TextInput,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { Colors } from "@/constants/theme";
import { styles } from "../../styles/homeScreen";

// Convex
import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Id } from "../../convex/_generated/dataModel";

// --------------------
// Types
// --------------------
type Payment = { id: string; name: string; amount: number; paymentIndex?: number };
type Category = {
  id: Id<"expenses"> | string;
  name: string;
  total: number;
  payments: Payment[];
  isDefault?: boolean;
};

export default function HomeScreen() {
  const colorScheme = useColorScheme() ?? "light";
  const themeColors = Colors[colorScheme];

  const [filterType, setFilterType] = useState<"Daily" | "Weekly" | "Monthly">("Daily");
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [dropdownOpen, setDropdownOpen] = useState<{
    id: string | number;
    x: number;
    y: number;
  } | null>(null);

  const [showAddCategory, setShowAddCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryIsDefault, setNewCategoryIsDefault] = useState(false);

  const addCategoryMutation = useMutation(api.expenses.addCategory);
  const updateCategoryMutation = useMutation(api.expenses.updateCategory);
  const deleteCategoryMutation = useMutation(api.expenses.deleteCategory);
  const addPaymentMutation = useMutation(api.expenses.addPayment);
  const updatePaymentMutation = useMutation(api.expenses.updatePayment);

  // --------------------
  // Compute date range
  // --------------------
  function computeRange(date: Date) {
    const s = new Date(date);
    const e = new Date(date);

    if (filterType === "Daily") {
      s.setHours(0, 0, 0, 0);
      e.setHours(23, 59, 59, 999);
    } else if (filterType === "Weekly") {
      const day = date.getDay();
      s.setDate(date.getDate() - day);
      s.setHours(0, 0, 0, 0);
      e.setDate(s.getDate() + 6);
      e.setHours(23, 59, 59, 999);
    } else {
      s.setDate(1);
      s.setHours(0, 0, 0, 0);
      e.setMonth(s.getMonth() + 1);
      e.setDate(0);
      e.setHours(23, 59, 59, 999);
    }
    return { start: s.toISOString(), end: e.toISOString(), sDate: s, eDate: e };
  }

  const { start: startDate, end: endDate, sDate, eDate } = computeRange(selectedDate);

  // --------------------
  // Fetch from Convex
  // --------------------
  const expenses = useQuery(api.expenses.listByRange, { start: startDate, end: endDate }) ?? [];

  // --------------------
  // Build categories list
  // --------------------
  const categories: Category[] = useMemo(() => {
    const mapped: Category[] = (expenses as any[]).map((e: any, expenseIndex: number) => ({
      id: String(e._id),
      name: e.category,
      total: e.amount ?? 0,
      payments: (e.payments ?? []).map((p: any, j: number) => ({
        id: `${expenseIndex}-${j}`,
        paymentIndex: j,
        name: p.name,
        amount: p.amount,
      })),
      isDefault: !!e.isDefault,
    }));

    if (filterType === "Daily") return mapped;

    // Merge by category name for Weekly/Monthly
    const byName = new Map<string, Category>();
    for (const cat of mapped) {
      if (!byName.has(cat.name)) {
        byName.set(cat.name, { ...cat, id: cat.name, payments: cat.payments.map(p => ({ ...p, paymentIndex: -1 })) });
      } else {
        const existing = byName.get(cat.name)!;
        existing.total += cat.total;
        existing.payments.push(...cat.payments.map(p => ({ ...p, paymentIndex: -1 })));
      }
    }
    return Array.from(byName.values());
  }, [expenses, filterType]);

  const totalExpenses = categories.reduce(
    (sum, c) => sum + c.total + c.payments.reduce((pSum, p) => pSum + p.amount, 0),
    0
  );

  const goPrev = () => {
    const d = new Date(selectedDate);
    if (filterType === "Daily") d.setDate(d.getDate() - 1);
    else if (filterType === "Weekly") d.setDate(d.getDate() - 7);
    else d.setMonth(d.getMonth() - 1);
    setSelectedDate(d);
  };
  const goNext = () => {
    const d = new Date(selectedDate);
    if (filterType === "Daily") d.setDate(d.getDate() + 1);
    else if (filterType === "Weekly") d.setDate(d.getDate() + 7);
    else d.setMonth(d.getMonth() + 1);
    setSelectedDate(d);
  };

  const addNewCategory = async () => {
    if (!newCategoryName) return;

    await addCategoryMutation({ date: selectedDate.toISOString(), name: newCategoryName });
    setNewCategoryName("");
    setNewCategoryIsDefault(false);
    setShowAddCategory(false);
  };

  const addPayment = async (catId: Id<"expenses"> | string) => {
    if (typeof catId === "string" && filterType !== "Daily") {
      const match = (expenses as any[]).find((e) => e.category === catId && !e.isDefault);
      if (match) {
        await addPaymentMutation({ expenseId: match._id, name: "New Payment", amount: 0 });
        return;
      } else {
        Alert.alert("Cannot add payment", "Switch to Daily view to add.");
        return;
      }
    }
    await addPaymentMutation({ expenseId: catId as Id<"expenses">, name: "New Payment", amount: 0 });
  };

  const updatePayment = async (
    catId: Id<"expenses"> | string,
    paymentIndex: number,
    name: string,
    amount: number
  ) => {
    if (typeof catId === "string" && filterType !== "Daily") {
      const match = (expenses as any[]).find((e) => e.category === catId && !e.isDefault);
      if (!match) {
        Alert.alert("Cannot edit", "Switch to Daily view to edit this item.");
        return;
      }
      await updatePaymentMutation({ expenseId: match._id, paymentIndex, name, amount });
      return;
    }

    await updatePaymentMutation({ expenseId: catId as Id<"expenses">, paymentIndex, name, amount });
  };

  function renderDateLabel() {
    if (filterType === "Daily") return selectedDate.toDateString();
    if (filterType === "Weekly") return `${sDate.toLocaleDateString()} - ${eDate.toLocaleDateString()}`;
    return selectedDate.toLocaleString("default", { month: "long", year: "numeric" });
  }

  return (
    <View style={[styles.container, { backgroundColor: themeColors.background }]}>
      {/* Top bar */}
      <View style={[styles.topBarCard, { backgroundColor: themeColors.card }]}>
        <Text style={[styles.appTitle, { color: themeColors.text }]}>Expenditure Tracker</Text>
      </View>

      {/* Inline filter bar */}
      <View style={[styles.filterCard, { backgroundColor: themeColors.card }]}>
        <View style={styles.segmentContainer}>
          {["Daily", "Weekly", "Monthly"].map((type) => (
            <TouchableOpacity
              key={type}
              style={[styles.segmentButton, filterType === type && { backgroundColor: themeColors.tint }]}
              onPress={() => setFilterType(type as any)}
            >
              <Text style={[styles.segmentText, filterType === type ? { color: "#fff" } : { color: themeColors.text }]}>{type}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.dateNav}>
          <TouchableOpacity onPress={goPrev}>
            <Ionicons name="chevron-back" size={22} color={themeColors.text} />
          </TouchableOpacity>
          <Text
            style={[styles.dateText, { color: themeColors.text }]}
            numberOfLines={2}
            adjustsFontSizeToFit
          >
            {renderDateLabel()}
          </Text>
          <TouchableOpacity onPress={goNext}>
            <Ionicons name="chevron-forward" size={22} color={themeColors.text} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Total */}
      <View style={[styles.totalCard, { backgroundColor: themeColors.card }]}>
        <Text style={[styles.totalLabel, { color: themeColors.text }]}>Total Spent</Text>
        <View style={styles.totalRow}>
          <Text style={[styles.totalRupee, { color: themeColors.tint }]}>₹</Text>
          <TextInput
            style={[styles.totalInput, { color: themeColors.tint }]}
            keyboardType="numeric"
            value={String(totalExpenses)}
            onChangeText={(text) => {
              console.log("Total changed to:", text);
            }}
          />
          {/*<TouchableOpacity onPress={() => setShowAddCategory(true)} style={styles.totalAddBtn}>
            <Ionicons name="add-circle-outline" size={22} color={themeColors.tint} />
          </TouchableOpacity>*/}
        </View>
      </View>

      {/* Global Dropdown with Outside Tap Close */}
      {dropdownOpen && (
        <>
          {/* Transparent overlay behind dropdown */}
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => setDropdownOpen(null)}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: "transparent",
              zIndex: 9998,
            }}
          />

          {/* Dropdown itself */}
          <View
            style={[
              styles.globalDropdown,
              {
                top: dropdownOpen.y - 10,
                left: dropdownOpen.x - 140,
                backgroundColor: themeColors.card,
                zIndex: 9999, // ensures it’s above overlay
              },
            ]}
          >
            <TouchableOpacity
              onPress={async () => {
                if (typeof dropdownOpen.id === "string" && filterType !== "Daily") {
                  Alert.alert("Edit not available", "Switch to Daily view to edit.");
                  return;
                }
                await updateCategoryMutation({
                  id: dropdownOpen.id as Id<"expenses">,
                  name: "Edit",
                });
                setDropdownOpen(null);
              }}
              style={styles.dropdownItem}
            >
              <Text style={{ color: themeColors.text }}>Edit</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={async () => {
                if (typeof dropdownOpen.id === "string" && filterType !== "Daily") {
                  Alert.alert("Delete not available", "Switch to Daily view to delete.");
                  return;
                }
                await deleteCategoryMutation({ id: dropdownOpen.id as Id<"expenses"> });
                setDropdownOpen(null);
              }}
              style={styles.dropdownItem}
            >
              <Text style={{ color: "red" }}>Delete</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={() => setDropdownOpen(null)} style={styles.dropdownItem}>
              <Text style={{ color: themeColors.text }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </>
      )}

      {/* Categories */}
      <FlatList
        data={categories}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ paddingBottom: 140 }}
        removeClippedSubviews={false} // 👈 Important fix for dropdown visibility
        renderItem={({ item: category }) => (
          <View style={[styles.categoryCard, { backgroundColor: themeColors.card }]}>
            <View style={styles.categoryHeader}>
              <Text style={[styles.categoryName, { color: themeColors.text }]}>
                {category.name}
                {category.isDefault ? " • default" : ""}
              </Text>

              {/* Total with ₹ symbol */}
              <View style={styles.categoryAmountRow}>
                <Text style={[styles.categoryRupee, { color: themeColors.tint }]}>₹</Text>
                <TextInput
                  style={[
                    styles.categoryAmountInput,
                    { color: themeColors.tint, borderColor: themeColors.border },
                  ]}
                  keyboardType="numeric"
                  value={String(category.total)}
                  onChangeText={(text) => {
                    console.log(`Category ${category.name} total changed to:`, text);
                  }}
                />
              </View>

              {/* Fixed Dropdown */}
              <View style={styles.dropdownWrapper}>
                <TouchableOpacity
                  onPress={(event) => {
                    const { pageY, pageX } = event.nativeEvent;
                    setDropdownOpen({ id: category.id, y: pageY, x: pageX });
                  }}
                >
                  <Ionicons name="ellipsis-vertical" size={20} color={themeColors.text} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Payments */}
            {category.payments.map((p, i) => (
              <View key={p.id} style={styles.paymentRow}>
                <TextInput
                  placeholder="For / Paid to"
                  placeholderTextColor={themeColors.placeholder}
                  style={[
                    styles.paymentInput,
                    { color: themeColors.text, borderColor: themeColors.border },
                  ]}
                  value={p.name}
                  onChangeText={(text) => {
                    if (filterType !== "Daily" || (p.paymentIndex ?? -1) < 0) {
                      Alert.alert("Cannot edit", "Switch to Daily view to edit this item.");
                      return;
                    }
                    updatePayment(category.id, p.paymentIndex!, text, p.amount);
                  }}
                />
                <TextInput
                  placeholder="₹"
                  keyboardType="numeric"
                  placeholderTextColor={themeColors.placeholder}
                  style={[
                    styles.paymentAmount,
                    { color: themeColors.text, borderColor: themeColors.border },
                  ]}
                  value={p.amount.toString()}
                  onChangeText={(text) => {
                    if (filterType !== "Daily" || (p.paymentIndex ?? -1) < 0) {
                      Alert.alert("Cannot edit", "Switch to Daily view to edit this item.");
                      return;
                    }
                    updatePayment(category.id, p.paymentIndex!, p.name, parseFloat(text) || 0);
                  }}
                />
              </View>
            ))}

            <TouchableOpacity onPress={() => addPayment(category.id)} style={styles.addPaymentBtn}>
              <Ionicons name="add-circle-outline" size={20} color={themeColors.tint} />
              <Text style={{ marginLeft: 6, color: themeColors.tint }}>Add Payment</Text>
            </TouchableOpacity>
          </View>
        )}
        ListFooterComponent={() => (
          <TouchableOpacity
            style={[styles.addCategoryFooter, { borderColor: themeColors.border }]}
            onPress={() => setShowAddCategory(true)}
          >
            <Ionicons name="add" size={20} color={themeColors.tint} />
            <Text style={{ marginLeft: 8, color: themeColors.tint }}>Add Category</Text>
          </TouchableOpacity>
        )}
      />

      {/* Floating Add Button */}
      <TouchableOpacity onPress={() => setShowAddCategory(true)} style={[styles.fab, { backgroundColor: themeColors.tint }]}>
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>

      {/* Add Category Input */}
      {showAddCategory && (
        <View style={[styles.addCategoryCard, { backgroundColor: themeColors.card }]}>
          <TextInput
            placeholder="Category name"
            placeholderTextColor={themeColors.placeholder}
            value={newCategoryName}
            onChangeText={setNewCategoryName}
            style={{ color: themeColors.text, fontSize: 16 }}
          />
          <View style={styles.addCategoryOptions}>
            <TouchableOpacity
              style={[styles.defaultToggle, newCategoryIsDefault && { backgroundColor: themeColors.tint }]}
              onPress={() => setNewCategoryIsDefault(v => !v)}
            >
              <Text style={newCategoryIsDefault ? { color: "#fff" } : { color: themeColors.text }}>
                {newCategoryIsDefault ? "Default (visible every day)" : "Make default"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={addNewCategory} style={[styles.addCategoryButton, { backgroundColor: themeColors.tint }]}>
              <Text style={{ color: "#fff", fontWeight: "600" }}>Add</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}
