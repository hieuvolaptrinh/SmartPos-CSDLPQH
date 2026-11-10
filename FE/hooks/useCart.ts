import * as React from "react";
import { toast } from "sonner";
import { Product } from "@/service/product.service";
import { CartItem } from "@/components/receipt";

interface UseCartReturn {
  cartItems: CartItem[];
  setCartItems: React.Dispatch<React.SetStateAction<CartItem[]>>;
  addProduct: (product: Product) => void;
  updateQuantity: (productId: string, newQuantity: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
  totalAmount: number;
}

export function useCart(): UseCartReturn {
  const [cartItems, setCartItems] = React.useState<CartItem[]>([]);
  const cartItemsRef = React.useRef(cartItems);

  React.useEffect(() => {
    cartItemsRef.current = cartItems;
  }, [cartItems]);

  const addProduct = React.useCallback((product: Product) => {
    // CRITICAL: Block inactive products from being added to cart
    if (product.status === "inactive") {
      toast.error(`Không thể thêm: ${product.name}`, {
        description: "Sản phẩm này đang ngừng bán tại chi nhánh",
        id: `inactive-${product._id}`,
      });
      return;
    }

    const availableStock = product.stock ?? 0;

    // CRITICAL: Do not allow negative inventory - block out-of-stock products
    if (availableStock <= 0) {
      toast.error(`Không thể thêm: ${product.name}`, {
        description: "Sản phẩm đã hết hàng trong kho chi nhánh (Tồn kho: 0)",
        id: `out-of-stock-${product._id}`,
      });
      return;
    }

    const existingItem = cartItemsRef.current.find(
      (item) => item.productId === product._id
    );

    if (existingItem) {
      const maxStock = product.stock ?? existingItem.stock;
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

      const price = product.salePrice ?? product.currentSalePrice;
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
  }, []);

  const updateQuantity = React.useCallback(
    (productId: string, newQuantity: number) => {
      if (newQuantity < 1) {
        setCartItems((prev) =>
          prev.filter((item) => item.productId !== productId)
        );
        return;
      }

      const targetItem = cartItemsRef.current.find(
        (item) => item.productId === productId
      );
      if (
        targetItem &&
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
    []
  );

  const removeItem = React.useCallback((productId: string) => {
    setCartItems((prev) => prev.filter((item) => item.productId !== productId));
  }, []);

  const clearCart = React.useCallback(() => {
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
