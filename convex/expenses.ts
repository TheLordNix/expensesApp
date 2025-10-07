import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

type Payment = { name: string; amount: number };
type Expense = {
  _id: string;
  _creationTime: number;
  date: string;
  category: string;
  amount: number;
  payments?: Payment[];
};

// ------------------------
// Queries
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

    const defaultCats = ["Food", "Travel", "Shopping", "Other"];
    const mappedDefaults = defaultCats.map((name, idx) => ({
      _id: `default-${idx}`,
      date: args.start,
      category: name,
      amount: 0,
      payments: [],
      isDefault: true,
    }));

    return [...mappedExpenses, ...mappedDefaults];
  },
});

// ------------------------
// Mutations: Categories
// ------------------------
export const addCategory = mutation({
  args: { date: v.string(), name: v.string() },
  handler: async (ctx, args) => {
    await ctx.db.insert("expenses", {
      date: args.date,
      category: args.name,
      amount: 0,
      payments: [],
    });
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
  args: { expenseId: v.id("expenses"), name: v.string(), amount: v.number() },
  handler: async (ctx, args) => {
    const expense = await ctx.db.get(args.expenseId);
    if (!expense) return;

    const payments = [...(expense.payments ?? []), { name: args.name, amount: args.amount }];
    await ctx.db.patch(args.expenseId, { payments });
  },
});

export const updatePayment = mutation({
  args: { expenseId: v.id("expenses"), paymentIndex: v.number(), name: v.string(), amount: v.number() },
  handler: async (ctx, args) => {
    const expense = await ctx.db.get(args.expenseId);
    if (!expense?.payments) return;

    const payments = [...expense.payments];
    payments[args.paymentIndex] = { name: args.name, amount: args.amount };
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
