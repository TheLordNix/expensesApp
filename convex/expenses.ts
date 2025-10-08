import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

type Payment = { name: string; amount: number; date: string };
type Expense = {
  _id: string;
  _creationTime: number;
  date: string;
  category: string;
  amount: number;
  payments?: Payment[];
};

// ------------------------
// Queries (unchanged)
// ------------------------
export const listByRange = query({
  args: { start: v.string(), end: v.string() },
  handler: async (ctx, args) => {
    const expenses = await ctx.db
      .query("expenses")
      .filter((q) => q.gte(q.field("date"), args.start))
      .filter((q) => q.lte(q.field("date"), args.end))
      .collect();

    const mappedExpenses = expenses.map((e) => ({
      ...e,
      isDefault: false,
    }));

    return mappedExpenses;
  },
});

// ------------------------
// Mutations: Categories
// ------------------------
export const addCategory = mutation({
  args: {
    date: v.string(),
    name: v.string(),
    isDefault: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    // Normalize the date to YYYY-MM-DD (avoid time-based mismatches)
    const dateOnly = args.date.split("T")[0];

    // If it's a new "default" category, store it in the defaults table
    if (args.isDefault) {
      const exists = await ctx.db
        .query("defaults")
        .filter(q => q.eq(q.field("name"), args.name))
        .first();
      if (!exists) {
        await ctx.db.insert("defaults", { name: args.name, amount: 0, payments: [] });
      }
    }

    // Add the expense for the specific date
    const expenseId = await ctx.db.insert("expenses", {
      date: dateOnly,
      category: args.name,
      amount: 0,
      payments: [],
      isDefault: args.isDefault ?? false,
    });

    return expenseId;
  },
});

export const updateCategory = mutation({
  args: { id: v.id("expenses"), name: v.string() },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { category: args.name });
  },
});

export const deleteCategory = mutation({
  args: { id: v.id("expenses") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});

// ------------------------
// Mutations: Payments
// ------------------------
export const addPayment = mutation({
  args: {
    expenseId: v.id("expenses"),
    name: v.string(),
    amount: v.number(),
  },
  handler: async (ctx, args) => {
    const expense = await ctx.db.get(args.expenseId);
    if (!expense) return;

    const newPayment = {
      name: args.name,
      amount: args.amount,
      date: new Date().toISOString(),
    };

    const payments = [...(expense.payments ?? []), newPayment];
    await ctx.db.patch(args.expenseId, { payments });
  },
});

export const updatePayment = mutation({
  args: {
    expenseId: v.id("expenses"),
    paymentIndex: v.number(),
    name: v.string(),
    amount: v.number(),
  },
  handler: async (ctx, args) => {
    const expense = await ctx.db.get(args.expenseId);
    if (!expense?.payments) return;

    const payments = [...expense.payments];
    payments[args.paymentIndex] = { ...payments[args.paymentIndex], name: args.name, amount: args.amount };
    await ctx.db.patch(args.expenseId, { payments });
  },
});

export const deletePayment = mutation({
  args: { expenseId: v.id("expenses"), paymentIndex: v.number() },
  handler: async (ctx, args) => {
    const expense = await ctx.db.get(args.expenseId);
    if (!expense?.payments) return;

    const payments = [...expense.payments];
    payments.splice(args.paymentIndex, 1);
    await ctx.db.patch(args.expenseId, { payments });
  },
});

// ------------------------
// Ensure default categories exist
// ------------------------
export const ensureDefaults = mutation({
  args: { date: v.string() },
  handler: async (ctx, args) => {
    const dateOnly = args.date.split("T")[0]; // Normalize date

    // Built-in defaults (always exist)
    const builtInDefaults = ["Food", "Travel", "Shopping", "Other"];

    // User-added defaults from the "defaults" table
    const userDefaults = (await ctx.db.query("defaults").collect()).map(d => d.name);

    // Combine both
    const allDefaults = [...builtInDefaults, ...userDefaults];

    // Existing categories for that date
    const existing = await ctx.db.query("expenses")
      .filter(q => q.eq(q.field("date"), dateOnly))
      .collect();

    // Insert any that are missing
    for (const name of allDefaults) {
      if (!existing.find(e => e.category === name)) {
        await ctx.db.insert("expenses", {
          date: dateOnly,
          category: name,
          amount: 0,
          payments: [],
          isDefault: true,
        });
      }
    }
  },
});
