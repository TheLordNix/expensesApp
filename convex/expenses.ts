import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";

type Payment = { name: string; amount: number; date: string };
type Expense = {
  _id: string;
  _creationTime: number;
  date: string;
  category: string;
  amount: number;
  payments?: Payment[];
  isDefault?: boolean;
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

    return expenses.map((e) => ({
      ...e,
      isDefault: e.isDefault ?? false,
    }));
  },
});

// ------------------------
// Add Category
// ------------------------
export const addCategory = mutation({
  args: {
    date: v.string(),
    name: v.string(),
    isDefault: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const dateOnly = args.date.split("T")[0];

    // If it's a new default category → add to defaults
    if (args.isDefault) {
      const exists = await ctx.db
        .query("defaults")
        .filter((q) => q.eq(q.field("name"), args.name))
        .first();

      if (!exists) {
        await ctx.db.insert("defaults", {
          name: args.name,
          amount: 0,
          payments: [],
        });
      }
    }

    // Add the expense entry for this date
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

// ------------------------
// Update Category (edit name / toggle default)
// ------------------------
export const updateCategory = mutation({
  args: {
    id: v.id("expenses"),
    name: v.string(),
    isDefault: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const expense = await ctx.db.get(args.id);
    if (!expense) return;

    // Update the expense name (and optional isDefault)
    await ctx.db.patch(args.id, {
      category: args.name,
      ...(args.isDefault !== undefined ? { isDefault: args.isDefault } : {}),
    });

    // --- Handle default table sync ---
    const existingDefault = await ctx.db
      .query("defaults")
      .filter((q) => q.eq(q.field("name"), expense.category))
      .first();

    // If now marked as default → ensure exists in defaults
    if (args.isDefault) {
      if (!existingDefault) {
        await ctx.db.insert("defaults", { name: args.name, amount: 0, payments: [] });
      } else {
        // If name changed → update defaults entry
        await ctx.db.patch(existingDefault._id, { name: args.name });
      }
    } else {
      // If removing default → delete from defaults and remove unused empty entries
      if (existingDefault) await ctx.db.delete(existingDefault._id);

      const allExpenses = await ctx.db.query("expenses").collect();
      for (const e of allExpenses) {
        if (e.category === expense.category && (!e.payments || e.payments.length === 0)) {
          await ctx.db.delete(e._id);
        }
      }
    }
  },
});

// ------------------------
// Delete Category
// ------------------------
export const deleteCategory = mutation({
  args: { id: v.id("expenses") },
  handler: async (ctx, args) => {
    const expense = await ctx.db.get(args.id);
    if (!expense) return;

    // Delete this expense
    await ctx.db.delete(args.id);

    // If it was a default → remove from defaults
    if (expense.isDefault) {
      const existingDefault = await ctx.db
        .query("defaults")
        .filter((q) => q.eq(q.field("name"), expense.category))
        .first();
      if (existingDefault) {
        await ctx.db.delete(existingDefault._id);
      }

      // Also remove any empty occurrences of that category
      const allExpenses = await ctx.db.query("expenses").collect();
      for (const e of allExpenses) {
        if (e.category === expense.category && (!e.payments || e.payments.length === 0)) {
          await ctx.db.delete(e._id);
        }
      }
    }
  },
});

// ------------------------
// Payments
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
    payments[args.paymentIndex] = {
      ...payments[args.paymentIndex],
      name: args.name,
      amount: args.amount,
    };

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
// Ensure Defaults
// ------------------------
export const ensureDefaults = mutation({
  args: { date: v.string() },
  handler: async (ctx, args) => {
    const dateOnly = args.date.split("T")[0];
    const builtInDefaults = ["Food", "Travel", "Shopping", "Other"];
    const userDefaults = (await ctx.db.query("defaults").collect()).map((d) => d.name);
    const allDefaults = [...builtInDefaults, ...userDefaults];

    const existing = await ctx.db
      .query("expenses")
      .filter((q) => q.eq(q.field("date"), dateOnly))
      .collect();

    for (const name of allDefaults) {
      if (!existing.find((e) => e.category === name)) {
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

