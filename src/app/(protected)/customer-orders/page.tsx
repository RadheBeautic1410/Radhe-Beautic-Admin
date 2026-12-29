"use client";

import { Button } from "@/src/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/src/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/src/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/src/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/src/components/ui/sheet";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { Textarea } from "@/src/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/src/components/ui/select";
import { toast } from "sonner";
import { useTransition, useEffect, useState, KeyboardEvent } from "react";
import {
  getPendingCustomerOrders,
  acceptCustomerOrder,
  updateOrderTracking,
  getCustomerOrderById,
  cancelCustomerOrder,
  markCodCollected,
  markCustomerOrderRto,
} from "@/src/actions/customer-order";
import { estimateRtoCharge } from "@/src/actions/cod-charge";
import { Badge } from "@/src/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";
import {
  Eye,
  CheckCircle2,
  Truck,
  Search,
  X,
  Download,
  XCircle,
  MoreVertical,
  Printer,
  Clock3,
  BadgeCheck,
  RefreshCcw,
  Banknote,
  Undo2,
} from "lucide-react";
import { DialogDemo } from "@/src/components/dialog-demo";
import { OrderStatus, PaymentStatus } from "@prisma/client";
import { DeleteConfirmationDialog } from "@/src/components/delete-confirmation-dialog";
import { COURIER_SERVICES } from "@/src/lib/constants";
import { StockLocation } from "@/src/lib/godown";
import {
  StockLocationPicker,
  suggestStockLocation,
} from "../_components/godown/stock-location-picker";

/** Sizes the admin is sending for this order, keyed "CODE|SIZE" (matches acceptCustomerOrder). */
const sendingLines = (order: any) => {
  const lines = new Map<string, { code: string; size: string; quantity: number; sizeRow: any }>();
  for (const cp of order?.cart?.CartProduct || []) {
    for (const s of cp.adminSideSizes || []) {
      if (!s?.size || !(s.quantity > 0)) continue;
      const key = `${cp.kurti.code}|${s.size}`.toUpperCase();
      const prev = lines.get(key);
      lines.set(key, {
        code: String(cp.kurti.code).toUpperCase(),
        size: String(s.size).toUpperCase(),
        quantity: (prev?.quantity || 0) + s.quantity,
        sizeRow: (cp.kurti.sizes || []).find(
          (row: any) => String(row.size).toUpperCase() === String(s.size).toUpperCase()
        ),
      });
    }
  }
  return lines;
};

interface CartProduct {
  id: string;
  kurti: {
    id: string;
    code: string;
    category: string;
    images: Array<{ url: string }>;
    prices: any;
    sizes?: any[];
  };
  adminSideSizes?: Array<{ size: string; quantity: number }>;
  sizes: Array<{
    size: string;
    quantity: number;
    isLowerSize?: boolean;
    actualSize?: string;
  }>;
}

type PaymentMethodFilter = "ALL" | "ONLINE" | "COD";

interface CustomerOrder {
  id: string;
  orderId: string;
  status: OrderStatus;
  total: number;
  shippingCharge: number;
  shippingDiscount?: number | null;
  paymentStatus?: PaymentStatus | null;
  paymentTxnId?: string | null;
  paymentType?: string | null;
  paymentMethod?: string | null;
  rtoCharge?: number | null;
  codShipping?: number | null;
  codFee?: number | null;
  codReturnCover?: number | null;
  note?: string | null;
  paymentScreenshot?: string | null;
  courier?: string | null;
  trackingId?: string | null;
  cancleBy?: string | null;
  createdAt: Date;
  user: {
    id: string;
    name: string | null;
    phoneNumber: string;
    email: string | null;
  };
  shippingAddress: {
    fullName: string | null;
    phoneNumber: string | null;
    address: string;
    city: string | null;
    state: string | null;
    zipCode: string | null;
    landmark: string | null;
  };
  cart: {
    CartProduct: CartProduct[];
  };
}

const paymentTypes = [
  { value: "GPay", label: "GPay" },
  { value: "Phone Pay", label: "Phone Pay" },
  { value: "Paytm", label: "Paytm" },
  { value: "BHIM", label: "BHIM" },
  { value: "Cash", label: "Cash" },
  { value: "Bank Transfer", label: "Bank Transfer" },
  { value: "UPI", label: "UPI" },
  { value: "Card", label: "Card" },
  { value: "Cheque", label: "Cheque" },
];

const CustomerOrdersPage = () => {
  const [isPending, startTransition] = useTransition();
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [rtoOrder, setRtoOrder] = useState<CustomerOrder | null>(null);
  const [rtoChargeInput, setRtoChargeInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<CustomerOrder | null>(
    null,
  );
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [trackingDialogOpen, setTrackingDialogOpen] = useState(false);
  const [orderForTracking, setOrderForTracking] =
    useState<CustomerOrder | null>(null);
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "ALL">("ALL");
  const [orderIdFilter, setOrderIdFilter] = useState<string>("");
  const [phoneFilter, setPhoneFilter] = useState<string>("");
  const [paymentFilter, setPaymentFilter] = useState<PaymentMethodFilter>("ALL");
  const [draftPaymentFilter, setDraftPaymentFilter] = useState<PaymentMethodFilter>("ALL");
  const [draftStatusFilter, setDraftStatusFilter] = useState<OrderStatus | "ALL">(
    "ALL",
  );
  const [draftOrderIdFilter, setDraftOrderIdFilter] = useState<string>("");
  const [draftPhoneFilter, setDraftPhoneFilter] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(20);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [total, setTotal] = useState<number>(0);

  // Payment form state (for accepting orders)
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(
    PaymentStatus.PENDING,
  );
  const [paymentType, setPaymentType] = useState<string>("");
  const [stockLocations, setStockLocations] = useState<Record<string, StockLocation>>({});
  const [note, setNote] = useState<string>("");

  // Tracking form state (for updating tracking)
  const [courier, setCourier] = useState<string>("");
  const [trackingId, setTrackingId] = useState<string>("");
  const [updatingTracking, setUpdatingTracking] = useState(false);

  // Image viewer state
  const [selectedImageUrl, setSelectedImageUrl] = useState<string | null>(null);

  // Cancel order confirmation state
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [orderToCancel, setOrderToCancel] = useState<string | null>(null);
  const [printOrder, setPrintOrder] = useState<CustomerOrder | null>(null);
  const [printMeta, setPrintMeta] = useState<{ combinedAddress: string } | null>(
    null,
  );
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [refreshingPaymentOrderId, setRefreshingPaymentOrderId] = useState<
    string | null
  >(null);

  // Fetch orders based on filters and pagination
  const fetchOrders = async () => {
    try {
      setLoading(true);
      const result = await getPendingCustomerOrders(
        statusFilter,
        orderIdFilter.trim() || undefined,
        phoneFilter.trim() || undefined,
        page,
        pageSize,
        paymentFilter,
      );
      if (result.success && result.data) {
        setOrders(result.data as unknown as CustomerOrder[]);
        if (result.pagination) {
          setTotalPages(result.pagination.totalPages);
          setTotal(result.pagination.total);
        }
      } else if (result.error) {
        toast.error(result.error);
      }
    } catch (error) {
      console.error("Error fetching orders:", error);
      toast.error("Failed to fetch orders");
    } finally {
      setLoading(false);
    }
  };

  // Fetch orders when applied filters, pagination, or page size change
  useEffect(() => {
    fetchOrders();
  }, [statusFilter, orderIdFilter, phoneFilter, paymentFilter, page, pageSize]);

  const applyFilters = () => {
    setPage(1);
    setStatusFilter(draftStatusFilter);
    setOrderIdFilter(draftOrderIdFilter);
    setPhoneFilter(draftPhoneFilter);
    setPaymentFilter(draftPaymentFilter);
  };

  const handleFilterInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      applyFilters();
    }
  };

  // Handle view order details
  const handleViewOrder = async (order: CustomerOrder) => {
    // Fetch fresh order data
    const result = await getCustomerOrderById(order.id);
    if (result.success && result.data) {
      const freshOrder = result.data as unknown as CustomerOrder;
      const suggested: Record<string, StockLocation> = {};
      sendingLines(freshOrder).forEach((line, key) => {
        const loc = suggestStockLocation(line.sizeRow, line.quantity);
        if (loc) suggested[key] = loc;
      });
      setStockLocations(suggested);
      setSelectedOrder(freshOrder);
      setPaymentStatus(freshOrder.paymentStatus || PaymentStatus.PENDING);
      setPaymentType(freshOrder.paymentType || "");
      setNote(freshOrder.note || "");
      setCourier(freshOrder.courier || "");
      setTrackingId(freshOrder.trackingId || "");
      setViewDialogOpen(true);
    } else {
      setStockLocations({});
      setSelectedOrder(order);
      setPaymentStatus(order.paymentStatus || PaymentStatus.PENDING);
      setPaymentType(order.paymentType || "");
      setNote(order.note || "");
      setCourier(order.courier || "");
      setTrackingId(order.trackingId || "");
      setViewDialogOpen(true);
    }
  };

  // Handle accept order with payment details
  const handleAcceptOrder = (orderId: string) => {
    if (!paymentType.trim()) {
      toast.error("Please select a payment type");
      return;
    }

    const missing = Array.from(sendingLines(selectedOrder).entries())
      .filter(([key]) => !stockLocations[key])
      .map(([, line]) => `${line.code}-${line.size}`);
    if (missing.length > 0) {
      toast.error(`Choose where to take stock from for: ${missing.join(", ")}`);
      return;
    }

    startTransition(async () => {
      try {
        const result = await acceptCustomerOrder(orderId, {
          paymentStatus,
          paymentType: paymentType.trim(),
          note: note.trim() || undefined,
          stockLocations,
        });
        if (result.success) {
          toast.success(result.message || "Order accepted successfully");
          // Close the dialog immediately after saving payment
          setViewDialogOpen(false);
          setSelectedOrder(null);
          // Reset form fields
          setPaymentType("");
          setNote("");
          fetchOrders(); // Refresh the list
        } else if (result.error) {
          toast.error(result.error);
        }
      } catch (error) {
        console.error("Error accepting order:", error);
        toast.error("Failed to accept order");
      }
    });
  };

  // Handle open tracking dialog
  const handleOpenTrackingDialog = async (order: CustomerOrder) => {
    // Fetch fresh order data
    const result = await getCustomerOrderById(order.id);
    if (result.success && result.data) {
      const freshOrder = result.data as unknown as CustomerOrder;
      setOrderForTracking(freshOrder);
      setCourier(freshOrder.courier || "");
      setTrackingId(freshOrder.trackingId || "");
      setTrackingDialogOpen(true);
    } else {
      setOrderForTracking(order);
      setCourier(order.courier || "");
      setTrackingId(order.trackingId || "");
      setTrackingDialogOpen(true);
    }
  };

  // Handle cancel order click - show confirmation dialog
  const handleCancelOrderClick = (orderId: string) => {
    setOrderToCancel(orderId);
    setCancelDialogOpen(true);
  };

  // Handle cancel order confirmation
  const handleCancelOrderConfirm = () => {
    if (!orderToCancel) return;

    startTransition(async () => {
      try {
        const result = await cancelCustomerOrder(orderToCancel);
        if (result.success) {
          toast.success(result.message || "Order cancelled successfully");
          fetchOrders(); // Refresh the list
        } else if (result.error) {
          toast.error(result.error);
        }
      } catch (error) {
        console.error("Error cancelling order:", error);
        toast.error("Failed to cancel order");
      } finally {
        setCancelDialogOpen(false);
        setOrderToCancel(null);
      }
    });
  };

  const handleCodCollected = (order: CustomerOrder) => {
    if (!confirm(`Mark ${order.orderId} delivered and cash collected?`)) return;
    startTransition(async () => {
      const result = await markCodCollected(order.id);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message || "Cash collected");
      fetchOrders();
    });
  };

  const handleOpenRto = async (order: CustomerOrder) => {
    setRtoOrder(order);
    setRtoChargeInput(String((order.shippingCharge ?? 0) + (order.shippingDiscount ?? 0)));
    const res = await estimateRtoCharge(order.id);
    if ("charge" in res && typeof res.charge === "number") setRtoChargeInput(String(res.charge));
  };

  const handleRtoConfirm = () => {
    if (!rtoOrder) return;
    const charge = Number(rtoChargeInput);
    if (rtoChargeInput.trim() === "" || !Number.isFinite(charge) || charge < 0) {
      toast.error("Enter the return charge (0 or more)");
      return;
    }
    startTransition(async () => {
      const result = await markCustomerOrderRto(rtoOrder.id, charge);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message || "Marked RTO");
      setRtoOrder(null);
      fetchOrders();
    });
  };

  const canMarkCodCollected = (order: CustomerOrder) =>
    order.paymentMethod === "COD" &&
    order.paymentStatus !== PaymentStatus.COMPLETED &&
    (order.status === OrderStatus.SHIPPED || order.status === OrderStatus.DELIVERED);

  const canMarkRto = (order: CustomerOrder) =>
    order.status === OrderStatus.TRACKINGPENDING ||
    order.status === OrderStatus.SHIPPED ||
    (order.status === OrderStatus.DELIVERED && order.paymentStatus !== PaymentStatus.COMPLETED);

  // Handle update tracking
  const handleUpdateTracking = async (orderId: string) => {
    if (!courier.trim()) {
      toast.error("Please select a courier");
      return;
    }
    if (!trackingId.trim()) {
      toast.error("Please enter tracking ID");
      return;
    }

    setUpdatingTracking(true);
    try {
      const result = await updateOrderTracking(orderId, {
        courier: courier.trim(),
        trackingId: trackingId.trim(),
      });
      if (result.success) {
        toast.success(
          result.message || "Tracking information updated successfully",
        );
        // Close the tracking dialog
        setTrackingDialogOpen(false);
        setOrderForTracking(null);
        setCourier("");
        setTrackingId("");
        fetchOrders(); // Refresh the list
      } else if (result.error) {
        toast.error(result.error);
      }
    } catch (error) {
      console.error("Error updating tracking:", error);
      toast.error("Failed to update tracking information");
    } finally {
      setUpdatingTracking(false);
    }
  };

  const formatDate = (date: Date) => {
    return new Date(date).toLocaleString("en-US", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // Calculate total quantity for an order
  const calculateTotalQuantity = (order: CustomerOrder): number => {
    return order.cart.CartProduct.reduce((total, cartProduct) => {
      const productQuantity = cartProduct.sizes.reduce(
        (sum, size) => sum + size.quantity,
        0,
      );
      return total + productQuantity;
    }, 0);
  };

  // Prepare address preview
  const handlePrintAddress = async (order: CustomerOrder) => {
    try {
      // Combine name, mobile number, and address into a single string
      // Format: Name, Mobile Number, Address (newline separated for parsing)
      const name = order.shippingAddress.fullName || order.user.name || "";
      const mobileNo =
        order.shippingAddress.phoneNumber || order.user.phoneNumber || "";

      const addressParts: string[] = [];
      if (name) {
        addressParts.push(name);
      }
      if (mobileNo) {
        addressParts.push(mobileNo);
      }
      if (order.shippingAddress.address) {
        addressParts.push(order.shippingAddress.address);
      }
      if (order.shippingAddress.city && order.shippingAddress.state) {
        addressParts.push(
          `${order.shippingAddress.city}, ${order.shippingAddress.state}`,
        );
      } else if (order.shippingAddress.city) {
        addressParts.push(order.shippingAddress.city);
      } else if (order.shippingAddress.state) {
        addressParts.push(order.shippingAddress.state);
      }
      if (order.shippingAddress.zipCode) {
        addressParts.push(order.shippingAddress.zipCode);
      }
      if (order.shippingAddress.landmark) {
        addressParts.push(order.shippingAddress.landmark);
      }
      const combinedAddress = addressParts.join("\n");

      setPrintOrder(order);
      setPrintMeta({ combinedAddress });
      setPrintPreviewOpen(true);
    } catch (error) {
      console.error("Error printing address:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to print address",
      );
    }
  };

  const handlePrintFromPreview = () => {
    if (!printOrder || !printMeta) return;
    setPrintPreviewOpen(false);

    setTimeout(() => {
      const popup = window.open("", "_blank", "width=600,height=400");
      if (!popup) {
        alert("Please allow popups to print the address.");
        return;
      }

      const addressLines = printMeta.combinedAddress
        .split("\n")
        .map((line) => `<div>${line}</div>`)
        .join("");

      popup.document.write(`
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8" />
            <style>
              * { box-sizing: border-box; margin: 0; padding: 0; }
              @page { margin: 10mm; size: auto; }
              body { font-family: Arial, sans-serif; background: white; color: #000; }
              .header { border-bottom: 1px solid #ccc; padding-bottom: 12px; margin-bottom: 16px; }
              .title { font-size: 18px; font-weight: bold; }
              .order-id { font-size: 12px; color: #555; margin-top: 2px; }
              .address-box { border: 1px solid #ccc; border-radius: 8px; padding: 16px; }
              .to-label { font-size: 11px; color: #888; margin-bottom: 8px; }
              .address-line { font-size: 14px; line-height: 1.8; }
            </style>
          </head>
          <body>
            <div class="header">
              <div class="title">Shipping Address</div>
              <div class="order-id">Order: ${printOrder.orderId}</div>
            </div>
            <div class="address-box">
              <div class="to-label">To</div>
              <div class="address-line">${addressLines}</div>
            </div>
          </body>
        </html>
      `);
      popup.document.close();
      popup.focus();
      popup.print();
      popup.addEventListener("afterprint", () => popup.close());
    }, 350);

    setPrintOrder(null);
    setPrintMeta(null);
  };

  const handleRefreshPaymentStatus = async (orderId: string) => {
    try {
      setRefreshingPaymentOrderId(orderId);
      const result = await getCustomerOrderById(orderId);
      if (result.success && result.data) {
        const freshOrder = result.data as unknown as CustomerOrder;
        setOrders((prev) =>
          prev.map((order) => (order.id === orderId ? freshOrder : order)),
        );

        if (selectedOrder?.id === orderId) {
          setSelectedOrder(freshOrder);
        }

        toast.success(
          `Payment status refreshed: ${freshOrder.paymentStatus || "PENDING"}`,
        );
      } else if (result.error) {
        toast.error(result.error);
      } else {
        toast.error("Failed to refresh payment status");
      }
    } catch (error) {
      console.error("Error refreshing payment status:", error);
      toast.error("Failed to refresh payment status");
    } finally {
      setRefreshingPaymentOrderId(null);
    }
  };

  const getStatusBadge = (status: OrderStatus) => {
    const statusConfig: Record<OrderStatus, { label: string; className: string }> = {
      PENDING: { label: "Pending", className: "bg-yellow-500" },
      PROCESSING: { label: "Processing", className: "bg-blue-500" },
      SHIPPED: { label: "Shipped", className: "bg-purple-500" },
      TRACKINGPENDING: {
        label: "Tracking Pending",
        className: "bg-orange-500",
      },
      DELIVERED: { label: "Delivered", className: "bg-green-500" },
      CANCELLED: { label: "Cancelled", className: "bg-red-500" },
      REJECTED: { label: "Rejected", className: "bg-rose-600" },
      RTO: { label: "Returned (RTO)", className: "bg-stone-600" },
    };

    const config = statusConfig[status];
    return <Badge className={config.className}>{config.label}</Badge>;
  };

  const getPaymentStatusBadge = (status?: PaymentStatus | null) => {
    if (!status) return null;
    const statusConfig = {
      PENDING: {
        label: "Unpaid",
        icon: Clock3,
        className: "bg-slate-100 text-slate-800 border border-slate-300",
      },
      COMPLETED: {
        label: "Paid",
        icon: BadgeCheck,
        className: "bg-emerald-100 text-emerald-800 border border-emerald-300",
      },
    };
    const config = statusConfig[status] || statusConfig.PENDING;
    const Icon = config.icon;
    return (
      <Badge className={config.className}>
        <Icon className="h-3 w-3 mr-1" />
        {config.label}
      </Badge>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-gray-900 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading orders...</p>
        </div>
      </div>
    );
  }

  const isOrderPending = selectedOrder?.status === OrderStatus.PENDING;
  const isOrderTrackingPending =
    selectedOrder?.status === OrderStatus.TRACKINGPENDING;
  const isOrderAccepted =
    selectedOrder?.status === OrderStatus.PROCESSING ||
    selectedOrder?.status === OrderStatus.SHIPPED;
  const isOrderCancelled = selectedOrder?.status === OrderStatus.CANCELLED;
  const isOrderDelivered = selectedOrder?.status === OrderStatus.DELIVERED;
  const isOrderRejected = selectedOrder?.status === OrderStatus.REJECTED;

  return (
    <>
      <div className="app-content">
      <Card className="rounded-none w-full h-full">
        <CardHeader>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <CardTitle>Customer Orders</CardTitle>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <Label htmlFor="status-filter">Status:</Label>
                <Select
                  value={draftStatusFilter}
                  onValueChange={(value) =>
                    setDraftStatusFilter(value as OrderStatus | "ALL")
                  }
                >
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="All Orders" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Orders</SelectItem>
                    <SelectItem value={OrderStatus.PENDING}>Pending</SelectItem>
                    <SelectItem value={OrderStatus.TRACKINGPENDING}>
                      Tracking Pending
                    </SelectItem>
                    <SelectItem value={OrderStatus.PROCESSING}>
                      Processing
                    </SelectItem>
                    <SelectItem value={OrderStatus.SHIPPED}>Shipped</SelectItem>
                    <SelectItem value={OrderStatus.DELIVERED}>
                      Delivered
                    </SelectItem>
                    <SelectItem value={OrderStatus.CANCELLED}>
                      Cancelled
                    </SelectItem>
                    <SelectItem value={OrderStatus.RTO}>Returned (RTO)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2">
                <Label htmlFor="payment-filter">Payment:</Label>
                <Select
                  value={draftPaymentFilter}
                  onValueChange={(value) => setDraftPaymentFilter(value as PaymentMethodFilter)}
                >
                  <SelectTrigger id="payment-filter" className="w-[160px]">
                    <SelectValue placeholder="All Payments" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Payments</SelectItem>
                    <SelectItem value="ONLINE">Online</SelectItem>
                    <SelectItem value="COD">Cash on Delivery</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2">
                <Label htmlFor="order-id-filter">Order ID:</Label>
                <div className="relative">
                  <Search className="absolute left-2 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    id="order-id-filter"
                    placeholder="Search Order ID"
                    value={draftOrderIdFilter}
                    onChange={(e) => setDraftOrderIdFilter(e.target.value)}
                    onKeyDown={handleFilterInputKeyDown}
                    className="w-[200px] pl-8"
                  />
                  {draftOrderIdFilter && (
                    <button
                      onClick={() => setDraftOrderIdFilter("")}
                      className="absolute right-2 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Label htmlFor="phone-filter">Phone:</Label>
                <div className="relative">
                  <Search className="absolute left-2 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    id="phone-filter"
                    placeholder="Search Phone Number"
                    value={draftPhoneFilter}
                    onChange={(e) => setDraftPhoneFilter(e.target.value)}
                    onKeyDown={handleFilterInputKeyDown}
                    className="w-[200px] pl-8"
                  />
                  {draftPhoneFilter && (
                    <button
                      onClick={() => setDraftPhoneFilter("")}
                      className="absolute right-2 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <Button
                size="sm"
                onClick={applyFilters}
                className="flex items-center gap-2"
              >
                <Search className="h-4 w-4" />
                Search
              </Button>

              {(orderIdFilter || phoneFilter || statusFilter !== "ALL" || paymentFilter !== "ALL") && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setDraftStatusFilter("ALL");
                    setDraftOrderIdFilter("");
                    setDraftPhoneFilter("");
                    setDraftPaymentFilter("ALL");
                    setPaymentFilter("ALL");
                    setStatusFilter("ALL");
                    setOrderIdFilter("");
                    setPhoneFilter("");
                    setPage(1);
                  }}
                  className="flex items-center gap-2"
                >
                  <X className="h-4 w-4" />
                  Clear Filters
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {orders.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-gray-500 text-lg">
                {statusFilter === "ALL"
                  ? "No orders found"
                  : `No ${statusFilter.toLowerCase()} orders found`}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="block md:hidden space-y-3">
                {orders.map((order) => (
                  <Card key={order.id} className="border">
                    <CardContent className="p-4 space-y-3">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="font-semibold text-base mb-1">
                            {order.orderId}
                          </div>
                          <div className="text-sm text-gray-600">
                            {order.user.name || "N/A"}
                          </div>
                          <div className="text-sm text-gray-600">
                            {order.user.phoneNumber}
                          </div>
                        </div>
                        <div className="ml-2 flex flex-col items-end gap-1">
                          {getStatusBadge(order.status)}
                          {order.paymentMethod === "COD" && (
                            <Badge className="bg-amber-100 text-amber-900 border border-amber-300">COD</Badge>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-sm">
                        <div>
                          <span className="text-gray-500">Total:</span>
                          <span className="font-medium ml-1">
                            ₹{order.total.toFixed(2)}
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-500">Shipping:</span>
                          <span className="font-medium ml-1">
                            ₹{order.shippingCharge.toFixed(2)}
                            {!!order.shippingDiscount && (
                              <span className="ml-1 text-xs text-green-700">
                                (free, ₹{order.shippingDiscount.toFixed(2)} waived)
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="col-span-2">
                          <span className="text-gray-500">Date:</span>
                          <span className="font-medium ml-1 text-xs">
                            {formatDate(order.createdAt)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 pt-2 border-t">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleViewOrder(order)}
                          className="flex-1 min-w-[80px]"
                        >
                          <Eye className="h-4 w-4 mr-1" />
                          View
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handlePrintAddress(order)}
                          title="Print Address"
                          className="flex-1 min-w-[80px]"
                        >
                          <Printer className="h-4 w-4 mr-1" />
                          Print
                        </Button>
                        {order.status === OrderStatus.PENDING && (
                          <Button
                            variant="default"
                            size="sm"
                            onClick={() => handleViewOrder(order)}
                            disabled={isPending}
                            className="flex-1 min-w-[100px]"
                          >
                            <CheckCircle2 className="h-4 w-4 mr-1" />
                            Accept
                          </Button>
                        )}
                        {order.status === OrderStatus.TRACKINGPENDING && (
                          <Button
                            variant="default"
                            size="sm"
                            onClick={() => handleOpenTrackingDialog(order)}
                            disabled={updatingTracking}
                            className="flex-1 min-w-[120px]"
                          >
                            <Truck className="h-4 w-4 mr-1" />
                            Assign Tracking
                          </Button>
                        )}
                        {(order.status === OrderStatus.PENDING ||
                          order.status === OrderStatus.TRACKINGPENDING) && (
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => handleCancelOrderClick(order.id)}
                            disabled={isPending}
                            className="flex-1 min-w-[80px]"
                          >
                            <XCircle className="h-4 w-4 mr-1" />
                            Cancel
                          </Button>
                        )}
                        {canMarkCodCollected(order) && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleCodCollected(order)}
                            disabled={isPending}
                            className="flex-1 min-w-[120px]"
                          >
                            <Banknote className="h-4 w-4 mr-1" />
                            Cash Collected
                          </Button>
                        )}
                        {canMarkRto(order) && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleOpenRto(order)}
                            disabled={isPending}
                            className="flex-1 min-w-[100px]"
                          >
                            <Undo2 className="h-4 w-4 mr-1" />
                            Mark RTO
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Order ID</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead>Phone</TableHead>
                      <TableHead>Quantity</TableHead>
                      <TableHead>Total Amount</TableHead>
                      <TableHead>Grand Total</TableHead>
                      <TableHead>Payment</TableHead>
                      <TableHead>Order Date</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {orders.map((order) => {
                      const totalQuantity = calculateTotalQuantity(order);
                      const grandTotal = order.total + order.shippingCharge;
                      return (
                        <TableRow key={order.id}>
                          <TableCell className="font-medium">
                            {order.orderId}
                          </TableCell>
                          <TableCell>{order.user.name || "N/A"}</TableCell>
                          <TableCell>{order.user.phoneNumber}</TableCell>
                          <TableCell className="font-medium">
                            {totalQuantity}
                          </TableCell>
                          <TableCell>
                            ₹{order.total.toFixed(2)} + ₹
                            {order.shippingCharge.toFixed(2)}
                            {!!order.shippingDiscount && (
                              <div className="text-xs font-normal text-green-700">
                                Free shipping, ₹{order.shippingDiscount.toFixed(2)} waived
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="font-semibold">
                            ₹{grandTotal.toFixed(2)}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col items-start gap-1">
                              {order.paymentStatus ? (
                                getPaymentStatusBadge(order.paymentStatus)
                              ) : (
                                <span className="text-xs text-gray-500">-</span>
                              )}
                              {order.paymentMethod === "COD" && (
                                <Badge className="bg-amber-100 text-amber-900 border border-amber-300">COD</Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>{formatDate(order.createdAt)}</TableCell>
                          <TableCell>
                            <div className="space-y-1">
                              {getStatusBadge(order.status)}
                              {order.status === OrderStatus.CANCELLED &&
                                order.cancleBy && (
                                  <div className="text-[11px] text-gray-500">
                                    By: {order.cancleBy}
                                  </div>
                                )}
                              {order.status === OrderStatus.RTO && order.rtoCharge != null && (
                                <div className="text-[11px] text-red-600">Return cost: ₹{order.rtoCharge}</div>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="outline"
                                  size="icon"
                                  className="h-8 w-8"
                                  aria-label="Order actions"
                                >
                                  <MoreVertical className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-48">
                                <DropdownMenuItem
                                  onClick={() => handleViewOrder(order)}
                                >
                                  <Eye className="h-4 w-4 mr-2" />
                                  View
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => handlePrintAddress(order)}
                                >
                                  <Printer className="h-4 w-4 mr-2" />
                                  Print Address
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() =>
                                    handleRefreshPaymentStatus(order.id)
                                  }
                                  disabled={refreshingPaymentOrderId === order.id}
                                >
                                  <RefreshCcw className="h-4 w-4 mr-2" />
                                  {refreshingPaymentOrderId === order.id
                                    ? "Refreshing Payment..."
                                    : "Refresh Payment Status"}
                                </DropdownMenuItem>

                                {(order.status === OrderStatus.PENDING ||
                                  order.status ===
                                    OrderStatus.TRACKINGPENDING) && (
                                  <DropdownMenuSeparator />
                                )}

                                {order.status === OrderStatus.PENDING && (
                                  <DropdownMenuItem
                                    onClick={() => handleViewOrder(order)}
                                    disabled={isPending}
                                  >
                                    <CheckCircle2 className="h-4 w-4 mr-2" />
                                    Accept
                                  </DropdownMenuItem>
                                )}

                                {order.status === OrderStatus.TRACKINGPENDING && (
                                  <DropdownMenuItem
                                    onClick={() =>
                                      handleOpenTrackingDialog(order)
                                    }
                                    disabled={updatingTracking}
                                  >
                                    <Truck className="h-4 w-4 mr-2" />
                                    Assign Tracking
                                  </DropdownMenuItem>
                                )}

                                {(order.status === OrderStatus.PENDING ||
                                  order.status ===
                                    OrderStatus.TRACKINGPENDING) && (
                                  <DropdownMenuItem
                                    onClick={() =>
                                      handleCancelOrderClick(order.id)
                                    }
                                    disabled={isPending}
                                    className="text-red-600 focus:text-red-600"
                                  >
                                    <XCircle className="h-4 w-4 mr-2" />
                                    Cancel
                                  </DropdownMenuItem>
                                )}

                                {(canMarkCodCollected(order) || canMarkRto(order)) && (
                                  <DropdownMenuSeparator />
                                )}
                                {canMarkCodCollected(order) && (
                                  <DropdownMenuItem
                                    onClick={() => handleCodCollected(order)}
                                    disabled={isPending}
                                  >
                                    <Banknote className="h-4 w-4 mr-2" />
                                    Cash Collected
                                  </DropdownMenuItem>
                                )}
                                {canMarkRto(order) && (
                                  <DropdownMenuItem
                                    onClick={() => handleOpenRto(order)}
                                    disabled={isPending}
                                  >
                                    <Undo2 className="h-4 w-4 mr-2" />
                                    Mark RTO (returned)
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination Controls */}
              {totalPages > 1 && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-2 py-4 mt-4">
                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    <span className="text-sm text-gray-700">Rows per page</span>
                    <Select
                      value={`${pageSize}`}
                      onValueChange={(value) => {
                        setPageSize(parseInt(value));
                        setPage(1); // Reset to first page when page size changes
                      }}
                    >
                      <SelectTrigger className="w-[180px]">
                        {`${pageSize}`}
                      </SelectTrigger>
                      <SelectContent>
                        {[10, 20, 30, 40, 50].map((size) => (
                          <SelectItem key={size} value={`${size}`}>
                            {size}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <span className="text-sm text-gray-700">
                      Showing {(page - 1) * pageSize + 1} to{" "}
                      {Math.min(page * pageSize, total)} of {total} orders
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-700">
                      Page {page} of {totalPages}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage(1)}
                        disabled={page === 1}
                      >
                        {"<<"}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage(page - 1)}
                        disabled={page === 1}
                      >
                        {"<"}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage(page + 1)}
                        disabled={page === totalPages}
                      >
                        {">"}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage(totalPages)}
                        disabled={page === totalPages}
                      >
                        {">>"}
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* View Order Details Sheet */}
      <Sheet open={viewDialogOpen} onOpenChange={setViewDialogOpen}>
        <SheetContent
          side="right"
          className="w-full sm:w-[90vw] md:w-[75vw] p-0 flex flex-col"
        >
          <SheetHeader className="px-5 pt-5 pb-3 border-b flex-shrink-0">
            <SheetTitle className="text-xl font-bold">
              Order Details - {selectedOrder?.orderId}
            </SheetTitle>
            <SheetDescription className="text-sm mt-1">
              {isOrderPending
                ? "Review order details and add payment information before accepting"
                : "Order details and tracking information"}
            </SheetDescription>
          </SheetHeader>

          {selectedOrder && (
            <div className="flex-1 overflow-y-auto px-5 py-4">
              <div className="space-y-4">
                {/* Customer Information and Shipping Address - Side by Side */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">
                        Customer Information
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      <div>
                        <p className="text-xs text-gray-500">Name</p>
                        <p className="font-medium text-sm">
                          {selectedOrder.user.name || "N/A"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Phone</p>
                        <p className="font-medium text-sm">
                          {selectedOrder.user.phoneNumber}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Email</p>
                        <p className="font-medium text-sm">
                          {selectedOrder.user.email || "N/A"}
                        </p>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">
                        Shipping Address
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-1 text-sm">
                        <p className="font-medium">
                          {selectedOrder.shippingAddress.fullName || "N/A"}
                        </p>
                        <p>{selectedOrder.shippingAddress.address}</p>
                        <p>
                          {selectedOrder.shippingAddress.city &&
                          selectedOrder.shippingAddress.state
                            ? `${selectedOrder.shippingAddress.city}, ${selectedOrder.shippingAddress.state}`
                            : selectedOrder.shippingAddress.city ||
                              selectedOrder.shippingAddress.state ||
                              ""}
                          {selectedOrder.shippingAddress.zipCode
                            ? ` - ${selectedOrder.shippingAddress.zipCode}`
                            : ""}
                        </p>
                        {selectedOrder.shippingAddress.landmark && (
                          <p className="text-xs text-gray-500">
                            Landmark: {selectedOrder.shippingAddress.landmark}
                          </p>
                        )}
                        {selectedOrder.shippingAddress.phoneNumber && (
                          <p className="text-xs text-gray-500">
                            Phone: {selectedOrder.shippingAddress.phoneNumber}
                          </p>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* Order Products */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Order Products</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {selectedOrder.cart.CartProduct.map((cartProduct) => {
                        const totalQuantity =
                          Array.isArray(cartProduct.sizes) &&
                          cartProduct.sizes.length > 0
                            ? cartProduct.sizes.reduce(
                                (sum: number, sizeItem: any) =>
                                  sum + (sizeItem.quantity || 0),
                                0,
                              )
                            : 0;
                        return (
                          <div
                            key={cartProduct.id}
                            className="border rounded-lg p-2.5 space-y-1.5"
                          >
                            <div className="flex items-start gap-2">
                              {cartProduct.kurti.images?.[0]?.url && (
                                <img
                                  src={cartProduct.kurti.images[0].url}
                                  alt={cartProduct.kurti.code}
                                  className="w-14 h-14 object-cover rounded cursor-pointer hover:opacity-80 transition-opacity flex-shrink-0"
                                  onClick={() =>
                                    setSelectedImageUrl(
                                      cartProduct.kurti.images[0].url,
                                    )
                                  }
                                />
                              )}
                              <div className="flex-1 min-w-0">
                                <div className="font-semibold text-xs">
                                  {cartProduct.kurti.code.toUpperCase()}
                                </div>
                                <div className="text-xs text-gray-500 mt-0.5">
                                  {cartProduct.kurti.category}
                                </div>
                              </div>
                            </div>
                            <div className="space-y-0.5">
                              <div className="text-xs font-medium text-gray-600">
                                Sizes:
                              </div>
                              <div className="space-y-0.5">
                                {Array.isArray(cartProduct.sizes) &&
                                cartProduct.sizes.length > 0 ? (
                                  cartProduct.sizes.map(
                                    (sizeItem: any, idx: number) => (
                                      <div key={idx} className="text-xs">
                                        <span className="font-medium">
                                          {sizeItem.size?.toUpperCase() ||
                                            "N/A"}
                                        </span>
                                        <span className="text-gray-500 ml-1">
                                          (Qty: {sizeItem.quantity || 0})
                                        </span>
                                        {sizeItem.isLowerSize &&
                                          sizeItem.actualSize && (
                                            <span className="text-xs text-orange-600 ml-1">
                                              [
                                              {sizeItem.actualSize.toUpperCase()}
                                              ]
                                            </span>
                                          )}
                                      </div>
                                    ),
                                  )
                                ) : (
                                  <span className="text-xs text-gray-400">
                                    No sizes
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="pt-1 border-t">
                              <div className="flex justify-between items-center">
                                <span className="text-xs text-gray-500">
                                  Total:
                                </span>
                                <span className="font-semibold text-xs">
                                  {totalQuantity}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>

                {isOrderPending && sendingLines(selectedOrder).size > 0 && (
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">Take Stock From *</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {Array.from(sendingLines(selectedOrder).entries()).map(([key, line]) => (
                        <div key={key} className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold w-28">
                            {line.code}-{line.size} × {line.quantity}
                          </span>
                          <StockLocationPicker
                            sizeRow={line.sizeRow}
                            quantity={line.quantity}
                            value={stockLocations[key]}
                            onChange={(loc) =>
                              setStockLocations((prev) => ({ ...prev, [key]: loc }))
                            }
                          />
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}

                {/* Payment and Tracking Information - Side by Side */}
                {isOrderPending ? (
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">
                        Payment Information *
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {/* Customer payment gateway fields (read-only) */}
                      {(selectedOrder.paymentStatus ||
                        selectedOrder.paymentTxnId) && (
                        <div className="rounded-md border p-3 bg-muted/30 space-y-2">
                          <div className="flex justify-between items-start gap-2">
                            <div className="space-y-1">
                              <span className="text-xs text-gray-500">
                                Status:
                              </span>
                              <div>
                                {getPaymentStatusBadge(
                                  selectedOrder.paymentStatus,
                                ) || (
                                  <span className="text-xs text-gray-500">-</span>
                                )}
                              </div>
                            </div>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 px-2 text-xs"
                              onClick={() =>
                                handleRefreshPaymentStatus(selectedOrder.id)
                              }
                              disabled={
                                refreshingPaymentOrderId === selectedOrder.id
                              }
                            >
                              <RefreshCcw className="h-3.5 w-3.5 mr-1" />
                              {refreshingPaymentOrderId === selectedOrder.id
                                ? "Refreshing..."
                                : "Refresh"}
                            </Button>
                          </div>
                          {selectedOrder.paymentTxnId && (
                            <div className="flex justify-between items-center gap-3">
                              <span className="text-xs text-gray-500">
                                Txn ID:
                              </span>
                              <span className="font-medium text-xs break-all text-right">
                                {selectedOrder.paymentTxnId}
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <Label htmlFor="payment-status" className="text-sm">
                          Payment Status *
                        </Label>
                        <Select
                          value={paymentStatus}
                          onValueChange={(value) =>
                            setPaymentStatus(value as PaymentStatus)
                          }
                        >
                          <SelectTrigger className="h-9">
                            <SelectValue placeholder="Select payment status" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={PaymentStatus.PENDING}>
                              Pending
                            </SelectItem>
                            <SelectItem value={PaymentStatus.COMPLETED}>
                              Completed
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="payment-type" className="text-sm">
                          Payment Type *
                        </Label>
                        <Select
                          value={paymentType}
                          onValueChange={setPaymentType}
                        >
                          <SelectTrigger className="h-9">
                            <SelectValue placeholder="Select payment type" />
                          </SelectTrigger>
                          <SelectContent>
                            {paymentTypes.map((type) => (
                              <SelectItem key={type.value} value={type.value}>
                                {type.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="note" className="text-sm">
                          Note (Optional)
                        </Label>
                        <Textarea
                          id="note"
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder="Add any notes about this order..."
                          rows={2}
                          className="text-sm"
                        />
                      </div>
                      {selectedOrder.paymentScreenshot && (
                        <div className="space-y-1.5">
                          <Label className="text-sm">
                            Payment Screenshot (Uploaded by Customer):
                          </Label>
                          <img
                            src={selectedOrder.paymentScreenshot}
                            alt="Payment Screenshot"
                            className="w-full max-w-xs border rounded-md cursor-pointer hover:opacity-80 transition-opacity"
                            onClick={() =>
                              setSelectedImageUrl(
                                selectedOrder.paymentScreenshot!,
                              )
                            }
                          />
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Payment Information Display */}
                    {(isOrderTrackingPending || isOrderAccepted || isOrderCancelled || isOrderDelivered || isOrderRejected) &&
                      selectedOrder.paymentStatus && (
                        <Card>
                          <CardHeader className="pb-3">
                            <CardTitle className="text-base">
                              Payment Information
                            </CardTitle>
                          </CardHeader>
                          <CardContent className="space-y-2">
                            <div className="flex justify-between items-center">
                              <span className="text-xs text-gray-500">
                                Status:
                              </span>
                              {getPaymentStatusBadge(
                                selectedOrder.paymentStatus,
                              )}
                            </div>
                            {selectedOrder.paymentTxnId && (
                              <div className="flex justify-between items-center gap-3">
                                <span className="text-xs text-gray-500">
                                  Txn ID:
                                </span>
                                <span className="font-medium text-sm break-all ml-2 text-right">
                                  {selectedOrder.paymentTxnId}
                                </span>
                              </div>
                            )}
                            {selectedOrder.paymentType && (
                              <div className="flex justify-between items-center">
                                <span className="text-xs text-gray-500">
                                  Type:
                                </span>
                                <span className="font-medium text-sm">
                                  {selectedOrder.paymentType}
                                </span>
                              </div>
                            )}
                            {selectedOrder.note && (
                              <div>
                                <span className="text-xs text-gray-500">
                                  Note:
                                </span>
                                <p className="mt-1 text-xs">
                                  {selectedOrder.note}
                                </p>
                              </div>
                            )}
                            {selectedOrder.paymentScreenshot && (
                              <div>
                                <span className="text-xs text-gray-500 mb-1 block">
                                  Payment Screenshot:
                                </span>
                                <img
                                  src={selectedOrder.paymentScreenshot}
                                  alt="Payment Screenshot"
                                  className="w-full max-w-xs border rounded-md cursor-pointer hover:opacity-80 transition-opacity"
                                  onClick={() =>
                                    setSelectedImageUrl(
                                      selectedOrder.paymentScreenshot!,
                                    )
                                  }
                                />
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      )}

                    {/* Tracking Information Display */}
                    {(isOrderAccepted ||
                      (isOrderTrackingPending && selectedOrder.trackingId)) &&
                      selectedOrder.trackingId && (
                        <Card>
                          <CardHeader className="pb-3">
                            <CardTitle className="text-base">
                              Tracking Information
                            </CardTitle>
                          </CardHeader>
                          <CardContent className="space-y-2">
                            <div className="flex justify-between items-center">
                              <span className="text-xs text-gray-500">
                                Courier:
                              </span>
                              <span className="font-medium text-sm">
                                {COURIER_SERVICES.find(
                                  (c) => c.key === selectedOrder.courier,
                                )?.value ||
                                  selectedOrder.courier ||
                                  "N/A"}
                              </span>
                            </div>
                            <div className="flex justify-between items-center">
                              <span className="text-xs text-gray-500">
                                Tracking ID:
                              </span>
                              <span className="font-medium text-sm break-all ml-2 text-right">
                                {selectedOrder.trackingId}
                              </span>
                            </div>
                          </CardContent>
                        </Card>
                      )}
                  </div>
                )}

                {/* Order Summary */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Order Summary</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span>Subtotal:</span>
                        <span>₹{selectedOrder.total.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span>{selectedOrder.paymentMethod === "COD" ? "COD Delivery Charge:" : "Shipping Charge:"}</span>
                        <span>₹{selectedOrder.shippingCharge.toFixed(2)}</span>
                      </div>
                      {!!selectedOrder.shippingDiscount && (
                        <div className="text-xs text-green-700 pl-2">
                          Free shipping offer: ₹{selectedOrder.shippingDiscount.toFixed(2)} waived
                        </div>
                      )}
                      {selectedOrder.paymentMethod === "COD" && selectedOrder.codShipping != null && (
                        <div className="text-xs text-gray-500 pl-2">
                          Shipping ₹{selectedOrder.codShipping} + COD fee &amp; GST ₹{selectedOrder.codFee ?? 0} +
                          return cover ₹{selectedOrder.codReturnCover ?? 0} (rounded up)
                        </div>
                      )}
                      <div className="flex justify-between font-bold text-base border-t pt-2 mt-2">
                        <span>Total:</span>
                        <span>
                          ₹
                          {(
                            selectedOrder.total + selectedOrder.shippingCharge
                          ).toFixed(2)}
                        </span>
                      </div>
                      {selectedOrder.status === OrderStatus.CANCELLED && (
                        <div className="flex justify-between text-sm">
                          <span>Cancelled By:</span>
                          <span>{selectedOrder.cancleBy || "Unknown User"}</span>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          {selectedOrder && (
            <div className="flex justify-end gap-2 pt-3 pb-4 border-t bg-background flex-shrink-0 px-5">
              <Button
                variant="outline"
                onClick={() => {
                  setViewDialogOpen(false);
                  setPaymentType("");
                  setNote("");
                }}
              >
                Close
              </Button>
              {isOrderPending && (
                <Button
                  onClick={() => handleAcceptOrder(selectedOrder.id)}
                  disabled={isPending || !paymentType.trim()}
                >
                  <CheckCircle2 className="h-4 w-4 mr-2" />
                  Accept Order
                </Button>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={printPreviewOpen} onOpenChange={setPrintPreviewOpen}>
        <DialogContent className="max-w-[720px]">
          <DialogHeader>
            <DialogTitle>Address Preview</DialogTitle>
            <DialogDescription>
              This is exactly what will be printed.
            </DialogDescription>
          </DialogHeader>
          {printOrder && printMeta && (
            <div className="border rounded-lg p-4 bg-white">
              <div className="flex justify-between gap-4 items-start border-b pb-3 mb-4">
                <div>
                  <div className="text-lg font-bold">Shipping Address</div>
                  <div className="text-xs text-gray-600">
                    Order: <span className="font-semibold">{printOrder.orderId}</span>
                  </div>
                </div>
              </div>
              <div className="border rounded-lg p-4">
                <div className="text-xs text-gray-500 mb-2">To</div>
                <div className="whitespace-pre-wrap text-sm leading-6">
                  {printMeta.combinedAddress}
                </div>
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPrintPreviewOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handlePrintFromPreview}>
              <Printer className="h-4 w-4 mr-2" />
              Print
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Full Screen Image Viewer Dialog */}
      <Dialog
        open={!!selectedImageUrl}
        onOpenChange={(open) => !open && setSelectedImageUrl(null)}
      >
        <DialogContent className="max-w-[95vw] max-h-[95vh] w-auto h-auto p-0 bg-black/95 border-none overflow-hidden">
          <div className="relative w-full h-full flex items-center justify-center min-h-[400px]">
            <button
              onClick={() => setSelectedImageUrl(null)}
              className="absolute top-4 right-4 z-50 text-white bg-black/50 hover:bg-black/70 rounded-full p-2 transition-colors"
              aria-label="Close image viewer"
            >
              <X className="h-6 w-6" />
            </button>
            {selectedImageUrl && (
              <img
                src={selectedImageUrl}
                alt="Product image"
                className="max-w-[95vw] max-h-[95vh] object-contain"
                onClick={(e) => e.stopPropagation()}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Tracking Assignment Dialog */}
      <Dialog
        open={trackingDialogOpen}
        onOpenChange={setTrackingDialogOpen}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              Assign Tracking - {orderForTracking?.orderId}
            </DialogTitle>
            <DialogDescription>
              Enter courier and tracking ID for this order
            </DialogDescription>
          </DialogHeader>

          {orderForTracking && (
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Order Information</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm text-gray-500">Customer</p>
                      <p className="font-medium">
                        {orderForTracking.user.name || "N/A"}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">Total Amount</p>
                      <p className="font-medium">
                        ₹{orderForTracking.total.toFixed(2)}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">
                    Tracking Information *
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="tracking-courier">Courier *</Label>
                    <Select value={courier} onValueChange={setCourier}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select courier" />
                      </SelectTrigger>
                      <SelectContent>
                        {COURIER_SERVICES.map((service) => (
                          <SelectItem key={service.key} value={service.key}>
                            {service.value}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="tracking-id-input">Tracking ID *</Label>
                    <Input
                      id="tracking-id-input"
                      value={trackingId}
                      onChange={(e) => setTrackingId(e.target.value)}
                      placeholder="Enter tracking ID"
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Action Buttons */}
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setTrackingDialogOpen(false);
                    setOrderForTracking(null);
                    setCourier("");
                    setTrackingId("");
                  }}
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => handleUpdateTracking(orderForTracking.id)}
                  disabled={
                    updatingTracking || !courier.trim() || !trackingId.trim()
                  }
                >
                  <Truck className="h-4 w-4 mr-2" />
                  {updatingTracking ? "Saving..." : "Save Tracking"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* RTO Dialog */}
      <Dialog open={!!rtoOrder} onOpenChange={(open) => !open && setRtoOrder(null)}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Mark returned (RTO)</DialogTitle>
            <DialogDescription>
              {rtoOrder?.orderId}: the parcel came back. Its pieces go back to the godown, and the courier&apos;s
              return charge is booked as a loss.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="rto-charge">Return charge (₹)</Label>
            <Input
              id="rto-charge"
              type="number"
              min={0}
              value={rtoChargeInput}
              onChange={(e) => setRtoChargeInput(e.target.value)}
            />
            <p className="text-xs text-gray-500">
              Prefilled from the COD charge table. Change it if the courier billed differently.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setRtoOrder(null)} disabled={isPending}>
              Close
            </Button>
            <Button variant="destructive" onClick={handleRtoConfirm} disabled={isPending}>
              Mark RTO
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Cancel Order Confirmation Dialog */}
      <DeleteConfirmationDialog
        open={cancelDialogOpen}
        onOpenChange={setCancelDialogOpen}
        onConfirm={handleCancelOrderConfirm}
        title="Cancel Order"
        description={
          orderToCancel
            ? `Are you sure you want to cancel order "${orders.find((o) => o.id === orderToCancel)?.orderId || orderToCancel}"? This action will release reserved quantities and cannot be undone.`
            : "Are you sure you want to cancel this order? This action will release reserved quantities and cannot be undone."
        }
        confirmButtonText="Cancel Order"
        cancelButtonText="Keep Order"
        isLoading={isPending}
      />
      </div>
    </>
  );
};

export default CustomerOrdersPage;