"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import API from "../../../../../lib/api";
import Image from "next/image";
import { toast } from "react-hot-toast";
import { AxiosError } from "axios";

interface User {
  _id: string;
  name: string;
  email: string;
}

interface Address {
  label: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

interface OrderItem {
  _id: string;
  name: string;
  price: number;
  quantity: number;
  image?: { url: string };
}

interface Order {
  _id: string;
  user: User;
  items: OrderItem[];
  total: number;
  paymentMethod: string;
  status: string;
  address: Address;
  userName: string;
  userEmail: string;
  reference: string;
  createdAt: string;
}

const statusColors: Record<string, string> = {
  paid: "bg-green-100 text-green-800 border-green-300",
  pending: "bg-yellow-100 text-yellow-800 border-yellow-300",
  shipped: "bg-blue-100 text-blue-800 border-blue-300",
  delivered: "bg-emerald-100 text-emerald-800 border-emerald-300",
  cancelled: "bg-red-100 text-red-800 border-red-300",
};

export default function OrderDetailPage() {
  const router = useRouter();
  const params = useParams();
  const orderId = params.id as string;

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [updating, setUpdating] = useState<boolean>(false);

  const fetchOrder = useCallback(async () => {
    try {
      const { data } = await API.get<Order>(`/admin/orders/${orderId}`);
      setOrder(data);
    } catch (error: unknown) {
      if (error instanceof AxiosError) {
        console.error(error.response?.data || error.message);
        toast.error(error.response?.data?.message || "Failed to fetch order");
      } else if (error instanceof Error) {
        console.error(error.message);
        toast.error(error.message);
      } else {
        console.error(error);
        toast.error("An unknown error occurred");
      }
      router.push("/admin/dashboard/orders");
    } finally {
      setLoading(false);
    }
  }, [orderId, router]);

  const updateStatus = async (newStatus: string) => {
    if (!order) return;

    setUpdating(true);
    try {
      const { data } = await API.put(`/admin/orders/${orderId}/status`, { status: newStatus });
      toast.success(data.message || "Status updated successfully");
      setOrder((prev) => (prev ? { ...prev, status: newStatus } : null));
    } catch (error: unknown) {
      if (error instanceof AxiosError) {
        console.error(error.response?.data || error.message);
        toast.error(error.response?.data?.message || "Failed to update status");
      } else if (error instanceof Error) {
        console.error(error.message);
        toast.error(error.message);
      } else {
        console.error(error);
        toast.error("An unknown error occurred");
      }
    } finally {
      setUpdating(false);
    }
  };

  useEffect(() => {
    fetchOrder();
  }, [fetchOrder]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading order details...</p>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <p className="text-red-600 text-lg">Order not found</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 py-8 px-4">
      <div className="max-w-4xl mx-auto">
        {/* Header with Back Button */}
        <div className="mb-8 flex items-center gap-4">
          <button
            onClick={() => router.back()}
            className="p-2 hover:bg-white rounded-lg transition-colors text-slate-600 hover:text-slate-900"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Order #{order.reference}</h1>
            <p className="text-slate-600 mt-1">
              {new Date(order.createdAt).toLocaleDateString("en-US", {
                year: "numeric",
                month: "long",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-6">
            {/* Status Section */}
            <div className={`border rounded-lg p-6 ${statusColors[order.status]} border-opacity-50`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium opacity-75">Current Status</p>
                  <p className="text-2xl font-bold capitalize mt-1">
                    {order.status}
                  </p>
                </div>
                <select
                  value={order.status}
                  onChange={(e) => updateStatus(e.target.value)}
                  disabled={updating}
                  className="px-4 py-2 border border-current rounded-lg font-medium cursor-pointer hover:bg-white hover:bg-opacity-20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value="paid">Paid</option>
                  <option value="pending">Pending</option>
                  <option value="shipped">Shipped</option>
                  <option value="delivered">Delivered</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>

            {/* Order Items */}
            <div className="bg-white border border-slate-200 rounded-lg p-6">
              <h2 className="text-xl font-semibold text-slate-900 mb-4">Order Items</h2>
              <div className="space-y-4">
                {order.items.map((item, idx) => (
                  <div
                    key={item._id}
                    className={`flex gap-4 pb-4 ${
                      idx !== order.items.length - 1 ? "border-b border-slate-200" : ""
                    }`}
                  >
                    {item.image?.url && (
                      <div className="relative w-20 h-20 rounded-lg overflow-hidden flex-shrink-0 bg-slate-100">
                        <Image
                          src={item.image.url}
                          alt={item.name}
                          fill
                          className="object-cover"
                        />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-slate-900 truncate">
                        {item.name}
                      </h3>
                      <p className="text-slate-600 mt-1">
                        Qty: <span className="font-medium">{item.quantity}</span>
                      </p>
                      <p className="text-slate-600 mt-1">
                        Price: <span className="font-medium">₦{item.price.toLocaleString()}</span>
                      </p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="font-semibold text-slate-900">
                        ₦{(item.price * item.quantity).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Order Summary */}
              <div className="mt-6 pt-4 border-t border-slate-200">
                <div className="flex justify-between items-center">
                  <span className="text-lg font-semibold text-slate-900">Total</span>
                  <span className="text-2xl font-bold text-blue-600">
                    ₦ {order.total.toLocaleString()}.00
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Customer Info */}
            <div className="bg-white border border-slate-200 rounded-lg p-6">
              <h3 className="text-lg font-semibold text-slate-900 mb-4">Customer Details</h3>
              <div className="space-y-3">
                <div>
                  <p className="text-sm text-slate-600">Name</p>
                  <p className="font-medium text-slate-900">{order.userName}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-600">Email</p>
                  <p className="font-medium text-slate-900 break-all">{order.userEmail}</p>
                </div>
                {order.user?.email && order.user.email !== order.userEmail && (
                  <div>
                    <p className="text-sm text-slate-600">Account Email</p>
                    <p className="font-medium text-slate-900 break-all">{order.user.email}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Shipping Address */}
            <div className="bg-white border border-slate-200 rounded-lg p-6">
              <h3 className="text-lg font-semibold text-slate-900 mb-4">Shipping Address</h3>
              <div className="space-y-2 text-sm">
                <p className="font-medium text-slate-900">{order.address.line1}</p>
                {order.address.line2 && (
                  <p className="text-slate-600">{order.address.line2}</p>
                )}
                <p className="text-slate-600">
                  {order.address.city}, {order.address.state} {order.address.postalCode}
                </p>
                <p className="text-slate-600">{order.address.country}</p>
              </div>
            </div>

            {/* Contact & Payment */}
            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <div>
                <p className="text-sm text-slate-600 mb-1">Phone</p>
                <p className="font-medium text-slate-900">{order.address.label || "Not provided"}</p>
              </div>
              <div>
                <p className="text-sm text-slate-600 mb-1">Payment Method</p>
                <p className="font-medium text-slate-900 capitalize">
                  {order.paymentMethod}
                </p>
              </div>
              <div>
                <p className="text-sm text-slate-600 mb-1">Reference</p>
                <p className="font-medium text-slate-900 break-all text-xs">{order.reference}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}