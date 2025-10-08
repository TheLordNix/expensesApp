// src/screens/HomeScreen.tsx
import React, { useState, useMemo, useEffect } from "react";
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
  const [dropdownOpen, setDropdownOpen] = useState<{ id: string | number; x: number; y: number } | null>(null);

  const [showAddCategory, setShowAddCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryIsDefault, setNewCategoryIsDefault] = useState(false);

  const [localCategories, setLocalCategories] = useState<Category[]>([]);

  // -------------------- Mutations --------------------
  const addCategoryMutation = useMutation(api.expenses.addCategory);
  const updateCategoryMutation = useMutation(api.expenses.updateCategory);
  const deleteCategoryMutation = useMutation(api.expenses.deleteCategory);
  const addPaymentMutation = useMutation(api.expenses.addPayment);
  const updatePaymentMutation = useMutation(api.expenses.updatePayment);
  const ensureDefaultsMutation = useMutation(api.expenses.ensureDefaults);

  // -------------------- Compute date range --------------------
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

  // -------------------- Fetch from Convex --------------------
  const expenses = useQuery(api.expenses.listByRange, { start: startDate, end: endDate }) ?? [];

  // -------------------- Ensure default categories exist --------------------
  useEffect(() => {
    (async () => {
      await ensureDefaultsMutation({ date: selectedDate.toISOString().split("T")[0] });
    })();
  }, [selectedDate]);

  // -------------------- Sync localCategories with DB --------------------
  useEffect(() => {
    if (expenses) {
      const mapped: Category[] = (expenses as any[]).map((e: any, expenseIndex: number) => ({
        id: String(e._id),
        name: e.category,
        total: (e.payments ?? []).reduce((sum: number, p: any) => sum + p.amount, e.amount ?? 0),
        payments: (e.payments ?? []).map((p: any, j: number) => ({
          id: `${expenseIndex}-${j}`,
          paymentIndex: j,
          name: p.name,
          amount: p.amount,
        })),
        isDefault: !!e.isDefault,
      }));
      setLocalCategories(mapped);
    }
  }, [expenses]);

  // -------------------- Derived data --------------------
  const categories = useMemo(() => {
    if (filterType === "Daily") return localCategories;
    const byName = new Map<string, Category>();
    for (const cat of localCategories) {
      if (!byName.has(cat.name)) {
        byName.set(cat.name, { ...cat, id: cat.name, payments: [...cat.payments] });
      } else {
        const existing = byName.get(cat.name)!;
        existing.total += cat.total;
        existing.payments.push(...cat.payments);
      }
    }
    return Array.from(byName.values());
  }, [localCategories, filterType]);

  const totalExpenses = categories.reduce(
    (sum, c) => sum + c.total,
    0
  );

  // -------------------- Date navigation --------------------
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

  // -------------------- Add category --------------------
  const addNewCategory = async () => {
    if (!newCategoryName) return;

    // If default, let backend handle inserting it for today
    if (newCategoryIsDefault) {
      // Add the new category to the backend defaults so it appears every day
      const newExpenseId = await addCategoryMutation({
        date: selectedDate.toISOString().split("T")[0],
        name: newCategoryName,
        isDefault: true,
      });

      if (!newExpenseId) return;

      // Add to local state so it shows immediately
      setLocalCategories((prev) => [
        ...prev,
        { id: newExpenseId, name: newCategoryName, total: 0, payments: [], isDefault: true },
      ]);
    } else {
      // Normal category for selected date
      const newExpenseId = await addCategoryMutation({
        date: selectedDate.toISOString().split("T")[0],
        name: newCategoryName,
        isDefault: false,
      });

      if (!newExpenseId) return;

      setLocalCategories((prev) => [
        ...prev,
        { id: newExpenseId, name: newCategoryName, total: 0, payments: [], isDefault: false },
      ]);
    }

    setNewCategoryName("");
    setNewCategoryIsDefault(false);
    setShowAddCategory(false);
  };

  // -------------------- Add payment --------------------
  const addPayment = async (catId: Id<"expenses"> | string) => {
    await addPaymentMutation({
      expenseId: catId as Id<"expenses">,
      name: "New Payment",
      amount: 0,
    });

    setLocalCategories((prev) =>
      prev.map((cat) =>
        cat.id === catId
          ? {
              ...cat,
              payments: [
                ...cat.payments,
                {
                  id: `${cat.id}-${cat.payments.length}`,
                  name: "New Payment",
                  amount: 0,
                  paymentIndex: cat.payments.length,
                },
              ],
              total: cat.total + 0, // initial payment zero
            }
          : cat
      )
    );
  };

  // -------------------- Update payment --------------------
  const updatePayment = async (
    catId: Id<"expenses"> | string,
    paymentIndex: number,
    name: string,
    amount: number
  ) => {
    await updatePaymentMutation({
      expenseId: catId as Id<"expenses">,
      paymentIndex,
      name,
      amount,
    });

    // Recalculate total for the category
    setLocalCategories((prev) =>
      prev.map((cat) =>
        cat.id === catId
          ? {
              ...cat,
              payments: cat.payments.map((p, i) =>
                i === paymentIndex ? { ...p, name, amount } : p
              ),
              total: cat.payments
                .map((p, i) => (i === paymentIndex ? amount : p.amount))
                .reduce((sum, a) => sum + a, 0),
            }
          : cat
      )
    );
  };

  // -------------------- Render date label --------------------
  function renderDateLabel() {
    if (filterType === "Daily") return selectedDate.toDateString();
    if (filterType === "Weekly")
      return `${sDate.toLocaleDateString()} - ${eDate.toLocaleDateString()}`;
    return selectedDate.toLocaleString("default", { month: "long", year: "numeric" });
  }

  // -------------------- UI --------------------
  return (
    <View style={[styles.container, { backgroundColor: themeColors.background }]}>
      {/* Top bar */}
      <View style={[styles.topBarCard, { backgroundColor: themeColors.card }]}>
        <Text style={[styles.appTitle, { color: themeColors.text }]}>Expenditure Tracker</Text>
      </View>

      {/* Filter Bar */}
      <View style={[styles.filterCard, { backgroundColor: themeColors.card }]}>
        <View style={styles.segmentContainer}>
          {["Daily", "Weekly", "Monthly"].map((type) => (
            <TouchableOpacity
              key={type}
              style={[
                styles.segmentButton,
                filterType === type && { backgroundColor: themeColors.tint },
              ]}
              onPress={() => setFilterType(type as any)}
            >
              <Text
                style={[
                  styles.segmentText,
                  filterType === type ? { color: "#fff" } : { color: themeColors.text },
                ]}
              >
                {type}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.dateNav}>
          <TouchableOpacity onPress={goPrev}>
            <Ionicons name="chevron-back" size={22} color={themeColors.text} />
          </TouchableOpacity>
          <Text style={[styles.dateText, { color: themeColors.text }]} numberOfLines={2}>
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
            editable={false}
          />
        </View>
      </View>

      {/* Categories List */}
      <FlatList
        data={categories}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ paddingBottom: 140 }}
        removeClippedSubviews={false}
        renderItem={({ item: category }) => (
          <View style={[styles.categoryCard, { backgroundColor: themeColors.card }]}>
            <View style={styles.categoryHeader}>
              <Text style={[styles.categoryName, { color: themeColors.text }]}>
                {category.name}
                {category.isDefault ? " • default" : ""}
              </Text>

              <View style={styles.categoryAmountRow}>
                <Text style={[styles.categoryRupee, { color: themeColors.tint }]}>₹</Text>
                <TextInput
                  style={[
                    styles.categoryAmountInput,
                    { color: themeColors.tint, borderColor: themeColors.border },
                  ]}
                  keyboardType="numeric"
                  value={String(category.total)}
                  editable={false}
                />
              </View>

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
            {category.payments.map((p) => (
              <View key={p.id} style={styles.paymentRow}>
                <TextInput
                  placeholder="For / Paid to"
                  placeholderTextColor={themeColors.placeholder}
                  style={[
                    styles.paymentInput,
                    { color: themeColors.text, borderColor: themeColors.border },
                  ]}
                  value={p.name}
                  onChangeText={(text) =>
                    updatePayment(category.id, p.paymentIndex!, text, p.amount)
                  }
                />
                <TextInput
                  placeholder="₹"
                  keyboardType="numeric"
                  placeholderTextColor={themeColors.placeholder}
                  style={[
                    styles.paymentAmount,
                    { color: themeColors.text, borderColor: themeColors.border },
                  ]}
                  value={String(p.amount)}
                  onChangeText={(text) =>
                    updatePayment(category.id, p.paymentIndex!, p.name, parseFloat(text) || 0)
                  }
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

      {/* Add Category Popup */}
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
