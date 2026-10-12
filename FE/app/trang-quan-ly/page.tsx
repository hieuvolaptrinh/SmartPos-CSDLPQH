"use client";

import * as React from "react";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ROUTES } from "@/configs/routes.config";
import { ShoppingCart, Store, Users, FileText } from "lucide-react";

export default function DashboardPage() {
  const { user } = useAuth();

  return (
    <div className="flex flex-1 flex-col gap-6 p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-primary">SmartPOS - Hệ thống Quản lý</h1>
        <p className="text-muted-foreground mt-1">
          Xin chào <span className="font-semibold text-foreground">{user?.name || user?.userName}</span> (Vai trò: <span className="uppercase text-primary font-medium">{user?.role}</span>)
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <ShoppingCart className="h-5 w-5 text-primary" />
              Bán hàng POS
            </CardTitle>
            <CardDescription>Màn hình POS thu ngân và tạo hóa đơn</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href={ROUTES.CREATE_INVOICE}>
              <Button className="w-full">Vào màn hình POS</Button>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" />
              Lịch sử Hóa đơn
            </CardTitle>
            <CardDescription>Xem danh sách và tra cứu hóa đơn bán lẻ</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href={ROUTES.INVOICES}>
              <Button variant="outline" className="w-full">Xem hóa đơn</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
