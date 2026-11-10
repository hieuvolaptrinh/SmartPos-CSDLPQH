import { BaseEntity } from "./common";

export interface Product extends BaseEntity {
  categoryId: string; // ObjectId
  name: string;
  desc?: string;
  barcode: string;
  unit: string;
  images?: string[];
  image?: string;
  currentSalePrice: number;
  status?: "active" | "inactive";
}

export interface BranchProduct extends BaseEntity {
  branchId: string; // ObjectId
  productId: string; // ObjectId
  productCode?: string;
  stock: number;
  minStock: number;
  salePrice?: number;
  lastImportPrice?: number;
  status?: "active" | "inactive";
}
