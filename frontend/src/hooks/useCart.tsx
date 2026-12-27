"use client";

import * as React from "react";
import { apiClient, ApiError } from "@/lib/api-client";
import type { Cart } from "@/types/api";
import { useToast } from "@/components/ui/Toast";

interface CartContextValue {
  cart: Cart | null;
  loading: boolean;
  mutating: boolean;
  error: string | null;
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  refreshCart: () => Promise<void>;
  addItem: (dishId: string, quantity?: number) => Promise<boolean>;
  updateItem: (itemId: string, quantity: number) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
}

const CartContext = React.createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { notify } = useToast();
  const [cart, setCart] = React.useState<Cart | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [mutating, setMutating] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = React.useState(false);

  const refreshCart = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.getCart();
      setCart(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setCart(null);
      } else {
        setError(err instanceof ApiError ? err.message : "Failed to load cart.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    apiClient
      .getCart()
      .then((data) => {
        if (active) {
          setCart(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          setCart(null);
        } else {
          setError(err instanceof ApiError ? err.message : "Failed to load cart.");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const addItem = React.useCallback(
    async (dishId: string, quantity = 1): Promise<boolean> => {
      setMutating(true);
      setError(null);
      try {
        const updated = await apiClient.addCartItem(dishId, quantity);
        setCart(updated);
        notify("Added to your cart.", "success");
        return true;
      } catch (err) {
        const msg =
          err instanceof ApiError ? err.message : "Could not add dish to cart.";
        setError(msg);
        notify(msg, "error");
        return false;
      } finally {
        setMutating(false);
      }
    },
    [notify]
  );

  const updateItem = React.useCallback(
    async (itemId: string, quantity: number) => {
      setMutating(true);
      setError(null);
      try {
        const updated = await apiClient.updateCartItem(itemId, quantity);
        setCart(updated);
      } catch (err) {
        const msg =
          err instanceof ApiError ? err.message : "Could not update quantity.";
        setError(msg);
        notify(msg, "error");
      } finally {
        setMutating(false);
      }
    },
    [notify]
  );

  const removeItem = React.useCallback(
    async (itemId: string) => {
      setMutating(true);
      setError(null);
      try {
        const updated = await apiClient.removeCartItem(itemId);
        setCart(updated);
        notify("Item removed from cart.", "success");
      } catch (err) {
        const msg =
          err instanceof ApiError ? err.message : "Could not remove item.";
        setError(msg);
        notify(msg, "error");
      } finally {
        setMutating(false);
      }
    },
    [notify]
  );

  return (
    <CartContext.Provider
      value={{
        cart,
        loading,
        mutating,
        error,
        drawerOpen,
        openDrawer: () => setDrawerOpen(true),
        closeDrawer: () => setDrawerOpen(false),
        refreshCart,
        addItem,
        updateItem,
        removeItem,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = React.useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider");
  }
  return ctx;
}
