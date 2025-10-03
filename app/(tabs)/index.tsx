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
// Types (extend with internal indices for safe editing)
// --------------------
type Payment = { id: string; name: string; amount: number; paymentIndex?: number };
type Subtopic = { id: string; name: string; payments: Payment[]; subIndex?: number };
type Category = {
  id: Id<"expenses"> | string;
  name: string;
  total: number;
  subtopics: Subtopic[];
  isDefault?: boolean;
};

export default function HomeScreen() {
  const colorScheme = useColorScheme() ?? "light";
  const themeColors = Colors[colorScheme];

  // view type
  const [filterType, setFilterType] = useState<"Daily" | "Weekly" | "Monthly">(
    "Daily"
  );
  // selected anchor date
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [dropdownOpen, setDropdownOpen] = useState<string | null>(null);

  // add category UI
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryIsDefault, setNewCategoryIsDefault] = useState(false);

  // Convex mutations
  const addCategoryMutation = useMutation(api.expenses.addCategory);
  // NOTE: `addDefaultCategory` does not exist in the backend you provided, so we DO NOT call it.
  const updateCategoryMutation = useMutation(api.expenses.updateCategory);
  const deleteCategoryMutation = useMutation(api.expenses.deleteCategory);
  const addSubtopicMutation = useMutation(api.expenses.addSubtopic);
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

  const { start: startDate, end: endDate, sDate, eDate } = computeRange(
    selectedDate
  );

  // --------------------
  // Fetch from Convex
  // --------------------
  const expenses = useQuery(api.expenses.listByRange, {
    start: startDate,
    end: endDate,
  }) ?? [];

  // --------------------
  // Build categories list and (if Weekly/Monthly) MERGE same-name categories
  // --------------------
  const categories: Category[] = useMemo(() => {
    // 1) Normalize DB items into consistent local structure, preserving numeric indices for DB-backed entries.
    const mapped: Category[] = (expenses as any[]).map((e: any, expenseIndex: number) => ({
      id: String(e._id),
      name: e.category,
      total: e.amount ?? 0,
      subtopics: (e.subtopics ?? []).map((s: any, i: number) => ({
        // id is unique per expense/subtopic
        id: `${expenseIndex}-${i}`,
        subIndex: i,
        name: s.name,
        payments: (s.payments ?? []).map((p: any, j: number) => ({
          id: `${expenseIndex}-${i}-${j}`, // unique key for React
          paymentIndex: j, // numeric index for DB-backed payment
          name: p.name,
          amount: p.amount,
        })),
      })),
      isDefault: !!e.isDefault,
    }));

    if (filterType === "Daily") {
      return mapped;
    }

    // 2) For Weekly/Monthly: group by category name and merge totals & subtopics
    const byName = new Map<string, Category>();

    for (const cat of mapped) {
      const key = cat.name;
      if (!byName.has(key)) {
        // create aggregated entry; mark merged payments as non-editable (paymentIndex = -1)
        byName.set(key, {
          id: key, // aggregated id = name
          name: cat.name,
          total: cat.total,
          subtopics: cat.subtopics.map((s, si) => ({
            id: `${key}-sub-${si}`,
            name: s.name,
            payments: s.payments.map((p, pi) => ({
              id: `${key}-pay-${si}-${pi}-${Math.random().toString(36).slice(2,6)}`,
              paymentIndex: -1, // aggregated (not editable here)
              name: p.name,
              amount: p.amount,
            })),
          })),
        });
      } else {
        const existing = byName.get(key)!;
        existing.total += cat.total;

        for (const s of cat.subtopics) {
          const found = existing.subtopics.find((es) => es.name === s.name);
          if (found) {
            // append payments (marked aggregated)
            for (const p of s.payments) {
              found.payments.push({
                id: `${key}-pay-${found.payments.length}-${Math.random().toString(36).slice(2,4)}`,
                paymentIndex: -1,
                name: p.name,
                amount: p.amount,
              });
            }
          } else {
            // push new subtopic into aggregated category
            existing.subtopics.push({
              id: `${key}-sub-${existing.subtopics.length}`,
              name: s.name,
              payments: s.payments.map((p, pi) => ({
                id: `${key}-pay-${existing.subtopics.length}-${pi}-${Math.random().toString(36).slice(2,5)}`,
                paymentIndex: -1,
                name: p.name,
                amount: p.amount,
              })),
            });
          }
        }
      }
    }

    return Array.from(byName.values());
  }, [expenses, filterType]);

  // --------------------
  // Total expenses sum
  // --------------------
  const totalExpenses = categories.reduce(
    (sum, c) =>
      sum +
      c.total +
      c.subtopics.reduce(
        (subSum, s) => subSum + s.payments.reduce((pSum, p) => pSum + p.amount, 0),
        0
      ),
    0
  );

  // --------------------
  // Date navigation
  // --------------------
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

  // --------------------
  // Actions: add category / subtopic / payment (uses convex)
  // Note: backend currently does NOT persist a global "defaults" table. If user selects "Make default",
  // we create a normal category for the selected date (you can add a persistent defaults table later).
  // --------------------
  const addNewCategory = async () => {
    if (!newCategoryName) return;

    if (newCategoryIsDefault) {
      // current backend: no persistent defaults API — create regular expense for selected date (best-effort)
      await addCategoryMutation({
        date: selectedDate.toISOString(),
        name: newCategoryName,
      });
      Alert.alert("Note", "Created category for the selected date. Persistent defaults require backend support.");
    } else {
      await addCategoryMutation({
        date: selectedDate.toISOString(),
        name: newCategoryName,
      });
    }
    setNewCategoryName("");
    setNewCategoryIsDefault(false);
    setShowAddCategory(false);
  };

  const addSubtopic = async (catId: Id<"expenses"> | string) => {
    // if aggregated (string key) try to find an underlying DB expense, else prompt
    if (typeof catId === "string" && filterType !== "Daily") {
      const match = (expenses as any[]).find((e) => e.category === catId && !e.isDefault);
      if (match) {
        await addSubtopicMutation({ id: match._id, name: "New Subtopic" });
        return;
      } else {
        Alert.alert("Cannot add subtopic", "Switch to Daily view to add.");
        return;
      }
    }
    await addSubtopicMutation({ id: catId as Id<"expenses">, name: "New Subtopic" });
  };

  const addPayment = async (catId: Id<"expenses"> | string, subIndex: number) => {
    if (typeof catId === "string" && filterType !== "Daily") {
      const match = (expenses as any[]).find((e) => e.category === catId && !e.isDefault);
      if (match) {
        await addPaymentMutation({ expenseId: match._id, subIndex, name: "New Payment", amount: 0 });
        return;
      } else {
        Alert.alert("Cannot add payment", "Switch to Daily view to add.");
        return;
      }
    }
    await addPaymentMutation({ expenseId: catId as Id<"expenses">, subIndex, name: "New Payment", amount: 0 });
  };

  // update payment (works only for DB-backed payments; aggregated ones are blocked earlier)
  const updatePayment = async (
    catId: Id<"expenses"> | string,
    subIndex: number,
    paymentIndex: number,
    name: string,
    amount: number
  ) => {
    if (typeof catId === "string" && filterType !== "Daily") {
      // aggregated -> find an underlying match if present
      const match = (expenses as any[]).find((e) => e.category === catId && !e.isDefault);
      if (!match) {
        Alert.alert("Cannot edit", "Switch to Daily view to edit this item.");
        return;
      }
      await updatePaymentMutation({
        expenseId: match._id,
        subIndex,
        paymentIndex,
        name,
        amount,
      });
      return;
    }

    await updatePaymentMutation({
      expenseId: catId as Id<"expenses">,
      subIndex,
      paymentIndex,
      name,
      amount,
    });
  };

  // --------------------
  // Render helpers
  // --------------------
  function renderDateLabel() {
    if (filterType === "Daily") {
      return selectedDate.toDateString();
    } else if (filterType === "Weekly") {
      const start = new Date(sDate);
      const end = new Date(eDate);
      return `${start.toLocaleDateString()} - ${end.toLocaleDateString()}`;
    } else {
      return selectedDate.toLocaleString("default", { month: "long", year: "numeric" });
    }
  }

  // --------------------
  // Render
  // --------------------
  return (
    <View style={[styles.container, { backgroundColor: themeColors.background }]}>
      {/* Top bar */}
      <View style={[styles.topBarCard, { backgroundColor: themeColors.card }]}>
        <Text style={[styles.appTitle, { color: themeColors.text }]}>
          Expenditure Tracker
        </Text>
      </View>

      {/* Inline filter bar */}
      <View style={[styles.filterCard, { backgroundColor: themeColors.card }]}>
        <View style={styles.segmentContainer}>
          <TouchableOpacity
            style={[
              styles.segmentButton,
              filterType === "Daily" && { backgroundColor: themeColors.tint },
            ]}
            onPress={() => setFilterType("Daily")}
          >
            <Text style={[styles.segmentText, filterType === "Daily" ? { color: "#fff" } : { color: themeColors.text }]}>Daily</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.segmentButton,
              filterType === "Weekly" && { backgroundColor: themeColors.tint },
            ]}
            onPress={() => setFilterType("Weekly")}
          >
            <Text style={[styles.segmentText, filterType === "Weekly" ? { color: "#fff" } : { color: themeColors.text }]}>Weekly</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.segmentButton,
              filterType === "Monthly" && { backgroundColor: themeColors.tint },
            ]}
            onPress={() => setFilterType("Monthly")}
          >
            <Text style={[styles.segmentText, filterType === "Monthly" ? { color: "#fff" } : { color: themeColors.text }]}>Monthly</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.dateNav}>
          <TouchableOpacity onPress={goPrev}>
            <Ionicons name="chevron-back" size={22} color={themeColors.text} />
          </TouchableOpacity>
          <Text
            style={[styles.dateText, { color: themeColors.text }]}
            numberOfLines={1}
            ellipsizeMode="tail"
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
        <Text style={[styles.totalLabel, { color: themeColors.text }]}>
          Total Spent
        </Text>
        <View style={styles.totalRow}>
          <Text style={[styles.totalText, { color: themeColors.tint }]}>
            ₹ {totalExpenses}
          </Text>
          <TouchableOpacity onPress={() => setShowAddCategory(true)} style={styles.totalAddBtn}>
            <Ionicons name="add-circle-outline" size={22} color={themeColors.tint} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Categories */}
      <FlatList
        data={categories}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ paddingBottom: 140 }}
        renderItem={({ item: category }) => (
          <View style={[styles.categoryCard, { backgroundColor: themeColors.card }]}>
            <View style={styles.categoryHeader}>
              <Text style={[styles.categoryName, { color: themeColors.text }]}>
                {category.name}
                {category.isDefault ? " • default" : ""}
              </Text>
              <Text style={[styles.categoryAmount, { color: themeColors.tint }]}>
                ₹ {category.total}
              </Text>
              <View style={styles.dropdownWrapper}>
                <TouchableOpacity
                  onPress={() => {
                    setDropdownOpen((prev) => prev === category.id ? null : category.id);
                  }}
                >
                  <Ionicons name="ellipsis-vertical" size={20} color={themeColors.text} />
                </TouchableOpacity>

                {dropdownOpen === category.id && (
                  <View style={[styles.dropdownMenu, { backgroundColor: themeColors.card }]}>
                    <TouchableOpacity
                      onPress={async () => {
                        if (typeof category.id === "string" && filterType !== "Daily") {
                          Alert.alert("Edit not available", "Switch to Daily view to edit.");
                          return;
                        }
                        await updateCategoryMutation({ id: category.id as Id<"expenses">, name: category.name });
                        setDropdownOpen(null);
                      }}
                      style={styles.dropdownItem}
                    >
                      <Text style={{ color: themeColors.text }}>Edit</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={async () => {
                        if (typeof category.id === "string" && filterType !== "Daily") {
                          Alert.alert("Delete not available", "Switch to Daily view to delete.");
                          return;
                        }
                        await deleteCategoryMutation({ id: category.id as Id<"expenses"> });
                        setDropdownOpen(null);
                      }}
                      style={styles.dropdownItem}
                    >
                      <Text style={{ color: "red" }}>Delete</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => setDropdownOpen(null)}
                      style={styles.dropdownItem}
                    >
                      <Text style={{ color: themeColors.text }}>Cancel</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            </View>

            {/* Subtopics */}
            <View style={styles.subtopicsWrapper}>
              {category.subtopics?.map((sub: Subtopic, subIndex: number) => (
                <View key={sub.id} style={[styles.subtopicContainer, { paddingLeft: 10 }]}>
                  <View style={styles.subtopicHeader}>
                    <Text style={{ color: themeColors.text, fontWeight: "500" }}>{sub.name}</Text>
                    <TouchableOpacity onPress={() => addPayment(category.id, subIndex)} style={styles.addPaymentBtn}>
                      <Ionicons name="add-circle-outline" size={20} color={themeColors.tint} />
                      <Text style={{ marginLeft: 6, color: themeColors.tint }}>Add Payment</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Payments */}
                  {sub.payments?.map((p: Payment) => (
                    <View key={p.id} style={styles.paymentRow}>
                      <TextInput
                        placeholder="For / Paid to"
                        placeholderTextColor={themeColors.placeholder}
                        style={[styles.paymentInput, { color: themeColors.text, borderColor: themeColors.border }]}
                        value={p.name}
                        onChangeText={(text) => {
                          // prevent editing aggregated/merged payments
                          if (filterType !== "Daily" || (p.paymentIndex ?? -1) < 0) {
                            Alert.alert("Cannot edit", "Switch to Daily view to edit this item.");
                            return;
                          }
                          // p.paymentIndex is numeric for DB-backed items
                          updatePayment(
                            category.id,
                            subIndex,
                            p.paymentIndex!,
                            text,
                            p.amount
                          );
                        }}
                      />
                      <TextInput
                        placeholder="₹"
                        keyboardType="numeric"
                        placeholderTextColor={themeColors.placeholder}
                        style={[styles.paymentAmount, { color: themeColors.text, borderColor: themeColors.border }]}
                        value={p.amount.toString()}
                        onChangeText={(text) => {
                          if (filterType !== "Daily" || (p.paymentIndex ?? -1) < 0) {
                            Alert.alert("Cannot edit", "Switch to Daily view to edit this item.");
                            return;
                          }
                          updatePayment(
                            category.id,
                            subIndex,
                            p.paymentIndex!,
                            p.name,
                            parseFloat(text) || 0
                          );
                        }}
                      />
                    </View>
                  ))}
                </View>
              ))}

              {/* Add Subtopic wide button */}
              <TouchableOpacity
                style={[styles.addSubtopicButton, { borderColor: themeColors.border }]}
                onPress={() => addSubtopic(category.id)}
              >
                <Ionicons name="add" size={18} color={themeColors.tint} />
                <Text style={{ marginLeft: 8, color: themeColors.tint }}>Add Subtopic</Text>
              </TouchableOpacity>
            </View>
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

      {/* Floating Add Button (add category) */}
      <TouchableOpacity
        onPress={() => setShowAddCategory(true)}
        style={[styles.fab, { backgroundColor: themeColors.tint }]}
      >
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
              onPress={() => setNewCategoryIsDefault((v) => !v)}
            >
              <Text style={ newCategoryIsDefault ? { color: "#fff" } : { color: themeColors.text } }>
                {newCategoryIsDefault ? "Default (visible every day)" : "Make default"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={addNewCategory}
              style={[styles.addCategoryButton, { backgroundColor: themeColors.tint }]}
            >
              <Text style={{ color: "#fff", fontWeight: "600" }}>Add</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}
