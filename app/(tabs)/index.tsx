// src/screens/HomeScreen.tsx
import React, { useState, useMemo, useEffect, useRef } from "react";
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

// -------------------- Types --------------------
type Payment = { id: string; name: string; amount: number; paymentIndex?: number };
type Category = {
  id: Id<"expenses"> | string;
  name: string;
  total: number;
  payments: Payment[];
  isDefault?: boolean;
};

// -------------------- Child Component for Payment Row --------------------
function PaymentRow({ categoryId, payment, updatePayment, deletePayment, themeColors }) {
  const [localName, setLocalName] = useState(payment.name);
  const [localAmount, setLocalAmount] = useState(
    payment.amount === 0 ? "" : String(payment.amount)
  );

  useEffect(() => {
    setLocalName(payment.name);
    setLocalAmount(payment.amount === 0 ? "" : String(payment.amount));
  }, [payment.name, payment.amount]);

  return (
    <View key={payment.id} style={styles.paymentRow}>
      {/* Payment name input */}
      <TextInput
        placeholder="For / Paid to"
        placeholderTextColor={themeColors.placeholder}
        style={[
          styles.paymentInput,
          { color: themeColors.text, borderColor: themeColors.border },
        ]}
        value={localName}
        onChangeText={setLocalName}
        onBlur={() => {
          if (localName !== payment.name) {
            updatePayment(categoryId, payment.paymentIndex!, localName, payment.amount, payment.id);
          }
        }}
      />

      {/* Amount input with ₹ symbol */}
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Text style={[styles.categoryRupee, { color: themeColors.tint }]}>₹</Text>
        <TextInput
          keyboardType="numeric"
          placeholder="0"
          placeholderTextColor={themeColors.placeholder}
          style={[
            styles.paymentAmount,
            { color: themeColors.text, borderColor: themeColors.border },
          ]}
          value={localAmount}
          onChangeText={(text) => {
            const cleaned = text.replace(/[^0-9.]/g, "");
            setLocalAmount(cleaned);
          }}
          onBlur={() => {
            const num = parseFloat(localAmount) || 0;
            if (num !== payment.amount) {
              updatePayment(categoryId, payment.paymentIndex!, payment.name, num, payment.id);
            }
          }}
        />
      </View>
      <TouchableOpacity
        onPress={() => deletePayment(categoryId, payment.paymentIndex!, payment.id)}
        style={{ marginLeft: 8 }}
      >
        <Ionicons name="trash-outline" size={18} color="red" />
      </TouchableOpacity>
    </View>
  );
}

// -------------------- Main Screen --------------------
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

  const [renamingCategoryId, setRenamingCategoryId] = useState<string | null>(null);
  const [renamingCategoryName, setRenamingCategoryName] = useState("");

  // Mutations
  const addCategoryMutation = useMutation(api.expenses.addCategory);
  const updateCategoryMutation = useMutation(api.expenses.updateCategory);
  const deleteCategoryMutation = useMutation(api.expenses.deleteCategory);
  const addPaymentMutation = useMutation(api.expenses.addPayment);
  const updatePaymentMutation = useMutation(api.expenses.updatePayment);
  const ensureDefaultsMutation = useMutation(api.expenses.ensureDefaults);
  const deletePaymentMutation = useMutation(api.expenses.deletePayment);

  const lastEnsuredDateRef = useRef<string | null>(null);
  const prevMappedRef = useRef<string | null>(null);

  // -------------------- Compute Range --------------------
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
  const expenses = useQuery(api.expenses.listByRange, { start: startDate, end: endDate }) ?? [];

  useEffect(() => {
    const dateKey = selectedDate.toISOString().split("T")[0];
    // only run once per date
    if (lastEnsuredDateRef.current === dateKey) return;
    lastEnsuredDateRef.current = dateKey;

    (async () => {
      try {
        await ensureDefaultsMutation({ date: dateKey });
      } catch (err) {
        console.warn("ensureDefaults failed", err);
      }
    })();
  }, [selectedDate, ensureDefaultsMutation]);


  useEffect(() => {
    if (!expenses) return;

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

    const newJson = JSON.stringify(mapped);
    if (prevMappedRef.current !== newJson) {
      prevMappedRef.current = newJson;
      setLocalCategories(mapped);
    }
  }, [expenses]);

  // -------------------- Derived --------------------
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

  const totalExpenses = categories.reduce((sum, c) => sum + c.total, 0);

  // -------------------- Helpers for aggregated actions --------------------
  const getExpenseIdsForCategory = (catId: Id<"expenses"> | string) => {
    if (filterType === "Daily") return [catId as Id<"expenses">];
    // aggregated view uses catId === category name
    return localCategories.filter((c) => c.name === catId).map((c) => c.id as Id<"expenses">);
  };

  const expenseIdFromPaymentId = (paymentId?: string) => {
    if (!paymentId) return null;
    const m = paymentId.match(/^(\d+)-\d+$/);
    if (!m) return null;
    const idx = parseInt(m[1], 10);
    const doc = (expenses as any[])[idx];
    if (!doc) return null;
    return String(doc._id);
  };

  // -------------------- Mutations --------------------
  const addNewCategory = async () => {
    if (!newCategoryName) return;
    const newExpenseId = await addCategoryMutation({
      date: selectedDate.toISOString().split("T")[0],
      name: newCategoryName,
      isDefault: newCategoryIsDefault,
    });
    if (!newExpenseId) return;

    setLocalCategories((prev) => [
      ...prev,
      { id: newExpenseId, name: newCategoryName, total: 0, payments: [], isDefault: newCategoryIsDefault },
    ]);
    setNewCategoryName("");
    setNewCategoryIsDefault(false);
    setShowAddCategory(false);
  };

  const addPayment = async (catId: Id<"expenses"> | string) => {
    // If daily, catId will be expense id — just add once
    if (filterType === "Daily") {
      await addPaymentMutation({ expenseId: catId as Id<"expenses">, name: "New Payment", amount: 0 });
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
              }
            : cat
        )
      );
      return;
    }

    // Aggregated view
    const isAgg = filterType !== "Daily";

    // Find a representative local category for this name (aggregated id will be the name)
    const rep = localCategories.find((c) => c.name === String(catId) || c.id === catId);

    // If this category is a default category, create/add a single payment dated to the actual phone date
    if (rep?.isDefault) {
      const todayKey = new Date().toISOString().split("T")[0];

      // Try to find an existing expense doc for today for this category in the queried expenses
      const todayDoc = (expenses as any[]).find(
        (e: any) =>
          e.category === rep.name &&
          // many schemas store date as YYYY-MM-DD string; try both e.date and e._id-based fallback
          (e.date === todayKey || String(e.date) === todayKey)
      );

      if (todayDoc) {
        const expenseId = String(todayDoc._id);
        await addPaymentMutation({ expenseId: expenseId as Id<"expenses">, name: "New Payment", amount: 0 });

        // update only the matching localCategories entry for today's expense
        setLocalCategories((prev) =>
          prev.map((cat) =>
            String(cat.id) === expenseId
              ? {
                  ...cat,
                  payments: [
                    ...cat.payments,
                    {
                      id: `${expenseId}-${cat.payments.length}`,
                      name: "New Payment",
                      amount: 0,
                      paymentIndex: cat.payments.length,
                    },
                  ],
                }
              : cat
          )
        );
        return;
      }

      // No today doc found: create today's expense (as default) then add the payment
      const newExpenseId = await addCategoryMutation({
        date: todayKey,
        name: rep.name,
        isDefault: true,
      });
      if (!newExpenseId) return;

      await addPaymentMutation({ expenseId: newExpenseId as Id<"expenses">, name: "New Payment", amount: 0 });

      // Add the newly created expense locally with one payment
      setLocalCategories((prev) => [
        ...prev,
        {
          id: newExpenseId,
          name: rep.name,
          total: 0,
          payments: [
            {
              id: `${newExpenseId}-0`,
              name: "New Payment",
              amount: 0,
              paymentIndex: 0,
            },
          ],
          isDefault: true,
        },
      ]);
      return;
    }

    // Non-default aggregated: add payment to every underlying expense with this category name (existing behavior)
    const ids = getExpenseIdsForCategory(catId);
    await Promise.all(ids.map((id) => addPaymentMutation({ expenseId: id as Id<"expenses">, name: "New Payment", amount: 0 })));
    setLocalCategories((prev) =>
      prev.map((cat) =>
        ids.includes(cat.id as Id<"expenses">)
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
            }
          : cat
      )
    );
  };

  const updatePayment = async (
    catId: Id<"expenses"> | string,
    paymentIndex: number,
    name: string,
    amount: number,
    paymentId?: string
  ) => {
    // If paymentId maps to a specific expense document, update only that doc's payment
    const expenseIdFromPayment = expenseIdFromPaymentId(paymentId);
    if (expenseIdFromPayment) {
      await updatePaymentMutation({ expenseId: expenseIdFromPayment as Id<"expenses">, paymentIndex, name, amount });
      setLocalCategories((prev) =>
        prev.map((cat) =>
          cat.id === expenseIdFromPayment
            ? {
                ...cat,
                payments: cat.payments.map((p, i) => (i === paymentIndex ? { ...p, name, amount } : p)),
                total: cat.payments
                  .map((p, i) => (i === paymentIndex ? amount : p.amount))
                  .reduce((sum, a) => sum + a, 0),
              }
            : cat
        )
      );
      return;
    }

    // Otherwise (daily mode or fallback), treat catId as expenseId and update that one
    const ids = getExpenseIdsForCategory(catId);
    // For updates across multiple docs we won't try to update payments with unknown paymentIndex in each doc.
    // If multiple ids found but no concrete paymentId, apply to each with same paymentIndex (best-effort).
    await Promise.all(ids.map((id) => updatePaymentMutation({ expenseId: id as Id<"expenses">, paymentIndex, name, amount })));
    setLocalCategories((prev) =>
      prev.map((cat) =>
        ids.includes(cat.id as Id<"expenses">)
          ? {
              ...cat,
              payments: cat.payments.map((p, i) => (i === paymentIndex ? { ...p, name, amount } : p)),
              total: cat.payments
                .map((p, i) => (i === paymentIndex ? amount : p.amount))
                .reduce((sum, a) => sum + a, 0),
            }
          : cat
      )
    );
  };

  const deletePayment = async (catId: Id<"expenses"> | string, paymentIndex: number, paymentId?: string) => {
    // If paymentId maps to a specific expense document, delete only that payment
    const expenseIdFromPayment = expenseIdFromPaymentId(paymentId);
    if (expenseIdFromPayment) {
      await deletePaymentMutation({ expenseId: expenseIdFromPayment as Id<"expenses">, paymentIndex });
      setLocalCategories((prev) =>
        prev.map((cat) =>
          cat.id === expenseIdFromPayment
            ? {
                ...cat,
                payments: cat.payments.filter((_, i) => i !== paymentIndex),
                total: cat.payments
                  .filter((_, i) => i !== paymentIndex)
                  .reduce((sum, p) => sum + p.amount, 0),
              }
            : cat
        )
      );
      return;
    }

    // Aggregated "delete" action without specific paymentId: delete that paymentIndex from each underlying expense (best-effort)
    const ids = getExpenseIdsForCategory(catId);
    await Promise.all(ids.map((id) => deletePaymentMutation({ expenseId: id as Id<"expenses">, paymentIndex })));
    setLocalCategories((prev) =>
      prev.map((cat) =>
        ids.includes(cat.id as Id<"expenses">)
          ? {
              ...cat,
              payments: cat.payments.filter((_, i) => i !== paymentIndex),
              total: cat.payments
                .filter((_, i) => i !== paymentIndex)
                .reduce((sum, p) => sum + p.amount, 0),
            }
          : cat
      )
    );
  };


  // -------------------- UI --------------------
  function renderDateLabel() {
    if (filterType === "Daily") return selectedDate.toDateString();
    if (filterType === "Weekly") return `${sDate.toLocaleDateString()} - ${eDate.toLocaleDateString()}`;
    return selectedDate.toLocaleString("default", { month: "long", year: "numeric" });
  }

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

  return (
    <View style={[styles.container, { backgroundColor: themeColors.background }]}>
      {/* Top Bar */}
      <View style={[styles.topBarCard, { backgroundColor: themeColors.card }]}>
        <Text style={[styles.appTitle, { color: themeColors.text }]}>Expenditure Tracker</Text>
      </View>

      {/* Filter Bar */}
      <View style={[styles.filterCard, { backgroundColor: themeColors.card }]}>
        <View style={styles.segmentContainer}>
          {["Daily", "Weekly", "Monthly"].map((type) => (
            <TouchableOpacity
              key={type}
              style={[styles.segmentButton, filterType === type && { backgroundColor: themeColors.tint }]}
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

      {/* Categories */}
      <FlatList
        data={categories}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ paddingBottom: 140 }}
        removeClippedSubviews={false}
        renderItem={({ item: category }) => (
          <View style={[styles.categoryCard, { backgroundColor: themeColors.card }]}>
            {/* Header */}
            <View style={styles.categoryHeader}>
              {renamingCategoryId === category.id ? (
                <TextInput
                  value={renamingCategoryName}
                  onChangeText={setRenamingCategoryName}
                  autoFocus
                  onBlur={async () => {
                    if (renamingCategoryName.trim() && renamingCategoryName !== category.name) {
                      // Find expense ids to update
                      const idsToUpdate = getExpenseIdsForCategory(category.id);
                      await Promise.all(idsToUpdate.map((id) =>
                        updateCategoryMutation({
                          id: id as Id<"expenses">,
                          name: renamingCategoryName.trim(),
                          isDefault: category.isDefault,
                        })
                      ));
                      setLocalCategories((prev) =>
                        prev.map((c) =>
                          idsToUpdate.includes(c.id as Id<"expenses">) ? { ...c, name: renamingCategoryName.trim() } : c
                        )
                      );
                    }
                    setRenamingCategoryId(null);
                  }}
                  style={[
                    styles.categoryName,
                    { borderBottomWidth: 1, borderColor: themeColors.tint, color: themeColors.text },
                  ]}
                />
              ) : (
                <Text style={[styles.categoryName, { color: themeColors.text }]}>
                  {category.name}
                  {category.isDefault ? " • default" : ""}
                </Text>
              )}

              {/* Category total */}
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

              {/* Dropdown */}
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
              <PaymentRow
                key={p.id}
                categoryId={category.id}
                payment={p}
                updatePayment={updatePayment}
                deletePayment={deletePayment}
                themeColors={themeColors}
              />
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
        <>
          {/* Transparent overlay to detect outside press */}
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => setShowAddCategory(false)}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: "rgba(0,0,0,0.2)",
              zIndex: 9998,
            }}
          />

          {/* Add Category Box */}
          <View
            style={[
              styles.addCategoryCard,
              { backgroundColor: themeColors.card, zIndex: 9999 },
            ]}
          >
            <TextInput
              placeholder="Category name"
              placeholderTextColor={themeColors.placeholder}
              value={newCategoryName}
              onChangeText={setNewCategoryName}
              style={{ color: themeColors.text, fontSize: 16 }}
            />
            <View style={styles.addCategoryOptions}>
              <TouchableOpacity
                style={[
                  styles.defaultToggle,
                  newCategoryIsDefault && { backgroundColor: themeColors.tint },
                ]}
                onPress={() => setNewCategoryIsDefault((v) => !v)}
              >
                <Text style={newCategoryIsDefault ? { color: "#fff" } : { color: themeColors.text }}>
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
        </>
      )}


      {/* Dropdown Menu */}
      {dropdownOpen && (
        <>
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
          <View
            style={{
              top: dropdownOpen.y - 10,
              left: dropdownOpen.x - 140,
              backgroundColor: themeColors.card,
              zIndex: 9999,
              position: "absolute",
              padding: 10,
              borderRadius: 10,
              shadowColor: "#000",
              shadowOpacity: 0.2,
              shadowOffset: { width: 0, height: 2 },
              shadowRadius: 4,
              elevation: 4,
            }}
          >
            <TouchableOpacity
              onPress={() => {
                // Support rename in aggregated views as well
                const category =
                  filterType === "Daily"
                    ? localCategories.find((c) => c.id === dropdownOpen?.id)
                    : localCategories.find((c) => c.name === String(dropdownOpen?.id));
                if (!category) return;
                setRenamingCategoryId(String(dropdownOpen?.id));
                setRenamingCategoryName(category.name);
                setDropdownOpen(null);
              }}
              style={styles.dropdownItem}
            >
              <Text style={{ color: themeColors.text }}>Rename</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={async () => {
                // Toggle default for all matching expense docs
                const isAgg = filterType !== "Daily";
                const ids = isAgg
                  ? getExpenseIdsForCategory(String(dropdownOpen?.id))
                  : [dropdownOpen?.id as Id<"expenses">];
                if (ids.length === 0) return;
                // determine new value by checking first matched localCategories entry
                const first = localCategories.find((c) => ids.includes(c.id as Id<"expenses">));
                const newVal = !(first?.isDefault);
                await Promise.all(ids.map((id) =>
                  updateCategoryMutation({
                    id: id as Id<"expenses">,
                    name: first?.name ?? String(dropdownOpen?.id),
                    isDefault: newVal,
                  })
                ));
                setLocalCategories((prev) =>
                  prev.map((c) => (ids.includes(c.id as Id<"expenses">) ? { ...c, isDefault: newVal } : c))
                );
                setDropdownOpen(null);
              }}
              style={styles.dropdownItem}
            >
              <Text style={{ color: themeColors.text }}>
                {localCategories.find((c) => c.id === dropdownOpen?.id || c.name === String(dropdownOpen?.id))?.isDefault
                  ? "Remove Default"
                  : "Make Default"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={async () => {
                // Delete: in aggregated mode delete all underlying expenses for this category name
                const isAgg = filterType !== "Daily";
                const ids = isAgg
                  ? getExpenseIdsForCategory(String(dropdownOpen?.id))
                  : [dropdownOpen?.id as Id<"expenses">];
                if (ids.length === 0) return;
                await Promise.all(ids.map((id) => deleteCategoryMutation({ id: id as Id<"expenses"> })));
                setLocalCategories((prev) => prev.filter((c) => !ids.includes(c.id as Id<"expenses">)));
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
    </View>
  );
}