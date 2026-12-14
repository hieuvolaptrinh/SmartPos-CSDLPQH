"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { Search, Package, Loader2, X, AlertCircle } from "lucide-react";
import { Product } from "@/service/product.service";
import { formatCurrency } from "@/utils/format.utils";
import { cn } from "@/lib/utils";

interface SmartProductInputProps {
  onProductSelect: (product: Product) => void;
  searchFn: (term: string) => Promise<Product[]>;
  getByBarcodeFn?: (barcode: string) => Promise<Product | null>;
  placeholder?: string;
  autoFocus?: boolean;
  /** Callback when barcode not found */
  onBarcodeNotFound?: (barcode: string) => void;
  /** If true, disables auto-refocus behavior */
  disableAutoRefocus?: boolean;
  /** Expose focus method to parent */
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export function SmartProductInput({
  onProductSelect,
  searchFn,
  getByBarcodeFn,
  placeholder = "Tìm kiếm theo tên hoặc mã sản phẩm...",
  autoFocus = true,
  onBarcodeNotFound,
  disableAutoRefocus = false,
  inputRef: externalInputRef,
}: SmartProductInputProps) {
  const [inputValue, setInputValue] = React.useState("");
  const [searchResults, setSearchResults] = React.useState<Product[]>([]);
  const [isSearching, setIsSearching] = React.useState(false);
  const [showDropdown, setShowDropdown] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = React.useState(-1);

  const internalInputRef = React.useRef<HTMLInputElement>(null);
  const inputRef = externalInputRef || internalInputRef;
  const dropdownRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (autoFocus) {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [autoFocus, inputRef]);

  const searchProducts = React.useCallback(
    async (term: string) => {
      if (!term.trim()) {
        setSearchResults([]);
        setShowDropdown(false);
        return;
      }

      setIsSearching(true);
      try {
        const results = await searchFn(term);
        setSearchResults(results);
        setShowDropdown(results.length > 0);
        setSelectedIndex(results.length > 0 ? 0 : -1);
      } catch {
        setSearchResults([]);
        setShowDropdown(false);
      } finally {
        setIsSearching(false);
      }
    },
    [searchFn]
  );

  React.useEffect(() => {
    if (!inputValue.trim()) {
      setSearchResults([]);
      setShowDropdown(false);
      return;
    }

    const timer = setTimeout(() => {
      searchProducts(inputValue);
    }, 250);

    return () => clearTimeout(timer);
  }, [inputValue, searchProducts]);

  const handleSelectProduct = (product: Product) => {
    onProductSelect(product);
    setInputValue("");
    setSearchResults([]);
    setShowDropdown(false);
    setSelectedIndex(-1);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (showDropdown && searchResults.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) => (prev < searchResults.length - 1 ? prev + 1 : 0));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : searchResults.length - 1));
        return;
      }
      if (e.key === "Escape") {
        setShowDropdown(false);
        setSelectedIndex(-1);
        return;
      }
    }

    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      if ((e as any).nativeEvent?.stopImmediatePropagation) {
        (e as any).nativeEvent.stopImmediatePropagation();
      }

      const hasValue = inputValue.trim().length > 0;
      if (hasValue) {
        if (showDropdown && selectedIndex >= 0 && searchResults[selectedIndex]) {
          handleSelectProduct(searchResults[selectedIndex]);
          return;
        }
        if (searchResults.length > 0) {
          handleSelectProduct(searchResults[0]);
          return;
        }
      }
      return;
    }
  };

  const handleClear = () => {
    setInputValue("");
    setSearchResults([]);
    setShowDropdown(false);
    setErrorMessage(null);
    setSelectedIndex(-1);
    inputRef.current?.focus();
  };

  // Close dropdown when clicking outside
  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node) &&
        inputRef.current &&
        !inputRef.current.contains(e.target as Node)
      ) {
        setShowDropdown(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [inputRef]);

  return (
    <div className="relative w-full">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
        <Input
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            if (searchResults.length > 0) {
              setShowDropdown(true);
            }
          }}
          placeholder={placeholder}
          className="pl-9 pr-10 h-10 w-full bg-background"
        />
        {isSearching ? (
          <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
        ) : (
          inputValue && (
            <button
              type="button"
              onClick={handleClear}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )
        )}
      </div>

      {/* Error message */}
      {errorMessage && (
        <div className="flex items-center gap-2 mt-2 p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-sm text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Search results dropdown */}
      {showDropdown && searchResults.length > 0 && (
        <div
          ref={dropdownRef}
          className="absolute z-50 w-full mt-1 bg-popover border rounded-lg shadow-lg max-h-72 overflow-y-auto"
        >
          {searchResults.map((product, index) => (
            <div
              key={product._id}
              className={cn(
                "flex items-center gap-3 p-3 cursor-pointer transition-colors border-b last:border-b-0",
                index === selectedIndex ? "bg-accent" : "hover:bg-accent/50"
              )}
              onClick={() => handleSelectProduct(product)}
              onMouseEnter={() => setSelectedIndex(index)}
            >
              {product.images && product.images.length > 0 ? (
                <img
                  src={product.images[0]}
                  alt={product.name}
                  className="w-12 h-12 object-cover rounded"
                />
              ) : (
                <div className="w-12 h-12 bg-muted rounded flex items-center justify-center">
                  <Package className="h-5 w-5 text-muted-foreground" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{product.name}</p>
                <p className="text-xs text-muted-foreground">
                  {product.barcode || "Không có mã"} • {product.inStock != null
                    ? (product.inStock ? "Còn hàng" : "Hết hàng")
                    : product.stock === 0 ? "Hết hàng" : product.stock != null ? `Tồn kho: ${product.stock} ${product.unit ?? ""}` : product.unit}
                </p>
              </div>
              <div className="text-right">
                <span className="text-sm font-semibold text-primary">
                  {formatCurrency(product.salePrice ?? product.currentSalePrice)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Hint text */}
      <p className="text-xs text-muted-foreground mt-2">
        Nhập tên hoặc mã sản phẩm để tìm kiếm. Sử dụng phím mũi tên và <kbd className="px-1 py-0.5 bg-muted rounded text-[10px]">Enter</kbd> để chọn nhanh.
      </p>
    </div>
  );
}
