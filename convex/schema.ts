import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // Stores all user-created (and default) expense categories
  expenses: defineTable({
    date: v.string(), // ISO date string (e.g., "2025-10-08")
    category: v.string(), // Category name (e.g., "Food", "Travel")
    amount: v.number(), // Total amount for the category
    payments: v.array(
      v.object({
        name: v.string(),   // Payment description
        amount: v.number(), // Payment amount
        date: v.string(),   // Payment date
      })
    ),
    isDefault: v.optional(v.boolean()), // ✅ Added for placeholder/default categories
  }),

  // Stores the base default categories for new users/dates
  defaults: defineTable({
    name: v.string(),   // Default category name
    amount: v.number(), // Default total (usually 0)
    payments: v.optional(
      v.array(
        v.object({
          name: v.string(),
          amount: v.number(),
          date: v.string(),
        })
      )
    ),
  }),
});
