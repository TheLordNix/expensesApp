import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

type Payment = { name: string; amount: number };
type Subtopic = { name: string; payments: Payment[] };
type Expense = {
  _id: string;
  _creationTime: number;
  date: string;
  category: string;
  amount: number;
  subtopics?: Subtopic[];
};

// ------------------------
// Queries
// ------------------------
export const listByRange = query({
  args: { start: v.string(), end: v.string() },
  handler: async (ctx, args) => {
    // get real expenses from DB
    const expenses = await ctx.db
      .query("expenses")
      .filter((q) => q.gte(q.field("date"), args.start))
      .filter((q) => q.lte(q.field("date"), args.end))
      .collect();

    // attach computed isDefault = false
    const mappedExpenses = expenses.map((e) => ({
      ...e,
      isDefault: false,
    }));

    // hardcoded defaults (not stored in DB)
    const defaultCats = ["Food", "Travel", "Shopping", "Other"];
    const mappedDefaults = defaultCats.map((name, idx) => ({
      _id: `default-${idx}`,
      date: args.start, // placeholder date
      category: name,
      amount: 0,
      subtopics: [],
      isDefault: true, // computed only, not in schema
    }));

    // merge both (frontend will deduplicate/merge for Weekly/Monthly)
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
      subtopics: [],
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
// Mutations: Subtopics
// ------------------------
export const addSubtopic = mutation({
  args: { id: v.id("expenses"), name: v.string() },
  handler: async (ctx, args) => {
    const expense = await ctx.db.get(args.id);
    if (!expense) return;

    const subtopics = [...(expense.subtopics ?? []), { name: args.name, payments: [] }];
    await ctx.db.patch(args.id, { subtopics });
  },
});

export const updateSubtopic = mutation({
  args: { expenseId: v.id("expenses"), subIndex: v.number(), name: v.string() },
  handler: async (ctx, args) => {
    const expense = await ctx.db.get(args.expenseId);
    if (!expense?.subtopics) return;

    const subtopics = [...expense.subtopics];
    subtopics[args.subIndex].name = args.name;

    await ctx.db.patch(args.expenseId, { subtopics });
  },
});

export const deleteSubtopic = mutation({
  args: { expenseId: v.id("expenses"), subIndex: v.number() },
  handler: async (ctx, args) => {
    const expense = await ctx.db.get(args.expenseId);
    if (!expense?.subtopics) return;

    const subtopics = expense.subtopics.filter((_sub, i) => i !== args.subIndex);
    await ctx.db.patch(args.expenseId, { subtopics });
  },
});

// ------------------------
// Mutations: Payments
// ------------------------
export const addPayment = mutation({
  args: { expenseId: v.id("expenses"), subIndex: v.number(), name: v.string(), amount: v.number() },
  handler: async (ctx, args) => {
    const expense = await ctx.db.get(args.expenseId);
    if (!expense?.subtopics) return;

    const subtopics = [...expense.subtopics];
    subtopics[args.subIndex].payments.push({ name: args.name, amount: args.amount });

    await ctx.db.patch(args.expenseId, { subtopics });
  },
});

export const updatePayment = mutation({
  args: {
    expenseId: v.id("expenses"),
    subIndex: v.number(),
    paymentIndex: v.number(),
    name: v.string(),
    amount: v.number(),
  },
  handler: async (ctx, args) => {
    const expense = await ctx.db.get(args.expenseId);
    if (!expense?.subtopics) return;

    const subtopics = [...expense.subtopics];
    subtopics[args.subIndex].payments[args.paymentIndex] = {
      name: args.name,
      amount: args.amount,
    };

    await ctx.db.patch(args.expenseId, { subtopics });
  },
});

export const deletePayment = mutation({
  args: { expenseId: v.id("expenses"), subIndex: v.number(), paymentIndex: v.number() },
  handler: async (ctx, args) => {
    const expense = await ctx.db.get(args.expenseId);
    if (!expense?.subtopics) return;

    const subtopics = [...expense.subtopics];
    subtopics[args.subIndex].payments.splice(args.paymentIndex, 1);

    await ctx.db.patch(args.expenseId, { subtopics });
  },
});
