import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },

  topBarCard: { padding: 16, borderRadius: 12, marginBottom: 12, marginTop: 18, shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 4, elevation: 3 },
  appTitle: { fontSize: 22, fontWeight: "700" },

  filterCard: { flexDirection: "row", alignItems: "center", borderRadius: 12, padding: 8, marginBottom: 12, shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 3, elevation: 2, justifyContent: "space-between" },
  segmentContainer: { flexDirection: "row", borderRadius: 8, overflow: "hidden" },
  segmentButton: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8, marginRight: 6 },
  segmentText: { fontSize: 14, fontWeight: "600" },

  dateNav: { flexDirection: "row", alignItems: "center", flexShrink: 1 },
  dateText: { fontSize: 14, marginHorizontal: 8, flexShrink: 1, textAlign: "center" },

  totalCard: { padding: 16, borderRadius: 12, marginBottom: 16, alignItems: "center", shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 4, elevation: 3 },
  totalLabel: { fontSize: 16, fontWeight: "500", marginBottom: 4 },
  totalRow: { flexDirection: "row", alignItems: "center" },
  totalText: { fontSize: 28, fontWeight: "bold" },
  totalAddBtn: { marginLeft: 10 },

  categoryCard: { borderRadius: 12, padding: 12, marginBottom: 12, shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 3, elevation: 2, overflow: "visible" },
  categoryHeader: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  categoryName: { flex: 1, fontSize: 16, fontWeight: "600" },
  categoryAmountRow: { flexDirection: "row", alignItems: "center", marginRight: 8 },
  categoryAmount: { fontSize: 16, fontWeight: "600", marginRight: 6 },

  dropdownWrapper: { position: "relative", overflow: "visible", zIndex: 30},
  dropdownMenu: { position: "absolute", top: 24, right: 0, minWidth: 120, borderRadius: 8, paddingVertical: 6, backgroundColor: "#222", shadowColor: "#000", shadowOpacity: 0.25, shadowRadius: 6, elevation: 6, zIndex: 999, overflow: "visible"},
  dropdownItem: { paddingVertical: 10, paddingHorizontal: 14, zIndex: 1000},
  globalDropdown: { position: "absolute", zIndex: 9999, borderRadius: 8, minWidth: 120, paddingVertical: 6, shadowColor: "#000", shadowOpacity: 0.25, shadowRadius: 6, elevation: 10},

  totalRupee: { fontSize: 28, fontWeight: "bold", marginRight: 4},
  totalInput: { fontSize: 28, fontWeight: "bold", textAlign: "center", minWidth: 80},

  categoryRupee: { fontSize: 16, fontWeight: "600", marginRight: 2},
  categoryAmountInput: { width: 60, borderBottomWidth: 1, fontSize: 16, fontWeight: "600", textAlign: "right", paddingVertical: 2},

  subtopicsWrapper: { marginTop: 6 },
  subtopicContainer: { marginTop: 6 },
  subtopicHeader: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4, alignItems: "center" },
  addPaymentBtn: { flexDirection: "row", alignItems: "center" },
  paymentRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 4, paddingLeft: 8, marginBottom: 8, },
  paymentInput: { flex: 1, borderBottomWidth: 1, marginRight: 8, fontSize: 14, paddingVertical: 4 },
  paymentAmount: { width: 80, borderBottomWidth: 1, fontSize: 14, paddingVertical: 4, textAlign: "right" },

  addSubtopicButton: { marginTop: 8, padding: 10, borderRadius: 8, borderWidth: 1, alignItems: "center", flexDirection: "row", justifyContent: "center" },

  addCategoryFooter: { marginTop: 12, padding: 12, borderRadius: 8, borderWidth: 1, alignItems: "center", flexDirection: "row", justifyContent: "center" },

  fab: { position: "absolute", right: 20, bottom: 20, padding: 16, borderRadius: 50, shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 6, elevation: 5 },

  addCategoryCard: { position: "absolute", bottom: 90, left: 16, right: 16, borderRadius: 12, padding: 12, shadowColor: "#000", shadowOpacity: 0.1, shadowRadius: 5, elevation: 3 },
  addCategoryOptions: { marginTop: 8, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  defaultToggle: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1 },
  addCategoryButton: { marginTop: 0, padding: 10, borderRadius: 8, alignItems: "center" },

  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "center", alignItems: "center",},
  modalCard: { width: "80%", padding: 20, borderRadius: 12},
  modalTitle: { fontSize: 16, marginBottom: 10},
  modalInput: { borderWidth: 1, borderRadius: 8, padding: 8},
  modalBtnRow: { flexDirection: "row", justifyContent: "flex-end", marginTop: 15},
  modalBtn: { marginLeft: 15},
});
