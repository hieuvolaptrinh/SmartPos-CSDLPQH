import * as React from "react";
import { toast } from "sonner";
import { Product } from "@/service/product.service";
import { CartItem } from "@/components/receipt";
import stockService from "@/service/stock.service";

interface UseCartReturn {
  cartItems: CartItem[];
  setCartItems: React.Dispatch<React.SetStateAction<CartItem[]>>;
  addProduct: (product: Product) => void;
  updateQuantity: (productId: string, newQuantity: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
  totalAmount: number;
}

export function useCart(staffBranchId?: string): UseCartReturn {
  const [cartItems, setCartItems] = React.useState<CartItem[]>([]);
  const cartItemsRef = React.useRef(cartItems);
  const pendingChecks = React.useRef(new Map<string, symbol>());

  React.useEffect(() => {
    cartItemsRef.current = cartItems;
  }, [cartItems]);

  const canAddQuantity = React.useCallback(async (productId: string, quantity: number) => {
    if (!staffBranchId) return true;
    if (pendingChecks.current.has(productId)) return false;
    const check = Symbol();
    pendingChecks.current.set(productId, check);
    try {
      const result = await stockService.checkAvailability(staffBranchId, productId, quantity);
      if (pendingChecks.current.get(productId) !== check) return false;
      if (result.data?.available) return true;
      toast.error("Không đủ hàng cho số lượng yêu cầu", { id: `stock-${productId}` });
    } catch {
      if (pendingChecks.current.get(productId) === check) {
        toast.error("Không thể kiểm tra tồn kho. Vui lòng thử lại.");
      }
    } finally {
      if (pendingChecks.current.get(productId) === check) pendingChecks.current.delete(productId);
    }
    return false;
  }, [staffBranchId]);

  const addProduct = React.useCallback(async (product: Product) => {
    // CRITICAL: Block inactive products from being added to cart
    if (product.status === "inactive") {
      toast.error(`Không thể thêm: ${product.name}`, {
        description: "Sản phẩm này đang ngừng bán tại chi nhánh",
        id: `inactive-${product._id}`,
      });
      return;
    }

    const price = product.salePrice ?? product.currentSalePrice;
    if (!Number.isFinite(price) || price <= 0) {
      toast.error("Sản phẩm chưa được đặt giá bán");
      return;
    }
    const availableStock = staffBranchId ? undefined : product.stock ?? 0;

    // CRITICAL: Do not allow negative inventory - block out-of-stock products
    if (product.inStock === false || (availableStock !== undefined && availableStock <= 0)) {
      toast.error(`Không thể thêm: ${product.name}`, {
        description: "Sản phẩm đã hết hàng trong kho chi nhánh",
        id: `out-of-stock-${product._id}`,
      });
      return;
    }

    const existingItem = cartItemsRef.current.find(
      (item) => item.productId === product._id
    );
    if (staffBranchId && !await canAddQuantity(product._id, (existingItem?.quantity ?? 0) + 1)) return;

    if (existingItem) {
      const maxStock = staffBranchId ? undefined : product.stock ?? existingItem.stock;
      if (maxStock !== undefined && existingItem.quantity + 1 > maxStock) {
        toast.error(`Vượt quá tồn kho: ${product.name}`, {
          description: `Tồn kho hiện tại chỉ còn ${maxStock} ${product.unit || "sản phẩm"}`,
          id: `max-stock-${product._id}`,
        });
        return;
      }

      toast.success(`+1 ${product.name}`, {
        id: `cart-${product._id}`,
      });
      setCartItems((prev) =>
        prev.map((item) =>
          item.productId === product._id
            ? { ...item, quantity: item.quantity + 1, stock: maxStock }
            : item
        )
      );
    } else {
      toast.success(`Đã thêm: ${product.name}`, {
        id: `cart-${product._id}`,
      });

      const newItem: CartItem = {
        productId: product._id,
        productName: product.name,
        barcode: product.barcode || "",
        quantity: 1,
        salePrice: price,
        unit: product.unit,
        image: product.images?.[0],
        stock: availableStock,
      };

      setCartItems((prev) => [...prev, newItem]);
    }
  }, [canAddQuantity, staffBranchId]);

  const updateQuantity = React.useCallback(
    async (productId: string, newQuantity: number) => {
      if (newQuantity < 1) {
        pendingChecks.current.delete(productId);
        setCartItems((prev) =>
          prev.filter((item) => item.productId !== productId)
        );
        return;
      }

      const targetItem = cartItemsRef.current.find(
        (item) => item.productId === productId
      );
      if (!targetItem) return;
      if (staffBranchId) {
        if (newQuantity <= targetItem.quantity) pendingChecks.current.delete(productId);
        else if (!await canAddQuantity(productId, newQuantity)) return;
      }
      if (
        !staffBranchId &&
        targetItem.stock !== undefined &&
        newQuantity > targetItem.stock
      ) {
        toast.error(`Vượt quá tồn kho: ${targetItem.productName}`, {
          description: `Số lượng tối đa có thể xuất là ${targetItem.stock} ${targetItem.unit || "sản phẩm"}`,
          id: `max-stock-${productId}`,
        });
        setCartItems((prev) =>
          prev.map((item) =>
            item.productId === productId
              ? { ...item, quantity: targetItem.stock! }
              : item
          )
        );
        return;
      }

      setCartItems((prev) =>
        prev.map((item) =>
          item.productId === productId
            ? { ...item, quantity: newQuantity }
            : item
        )
      );
    },
    [canAddQuantity, staffBranchId]
  );

  const removeItem = React.useCallback((productId: string) => {
    pendingChecks.current.delete(productId);
    setCartItems((prev) => prev.filter((item) => item.productId !== productId));
  }, []);

  const clearCart = React.useCallback(() => {
    pendingChecks.current.clear();
    setCartItems([]);
  }, []);

  const totalAmount = React.useMemo(
    () =>
      cartItems.reduce((sum, item) => sum + item.salePrice * item.quantity, 0),
    [cartItems]
  );

  return {
    cartItems,
    setCartItems,
    addProduct,
    updateQuantity,
    removeItem,
    clearCart,
    totalAmount,
  };
}
