import React, { useEffect, useRef } from "react";
import { View, ActivityIndicator } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import { NavigationContainer, createNavigationContainerRef } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";

import { colors } from "./src/theme";
import { AuthProvider, useAuth } from "./src/auth/AuthContext";
import { CartProvider, useCart } from "./src/cart/CartContext";
import { PromptProvider } from "./src/ui/Prompt";
import { ChooserProvider } from "./src/ui/Chooser";
import ErrorBoundary from "./src/ui/ErrorBoundary";
import { useOtaUpdate } from "./src/useOtaUpdate";
import LoginScreen from "./src/screens/LoginScreen";
import CatalogScreen from "./src/screens/CatalogScreen";
import StoreScreen from "./src/screens/StoreScreen";
import ProductScreen from "./src/screens/ProductScreen";
import CartScreen from "./src/screens/CartScreen";
import OrdersScreen from "./src/screens/OrdersScreen";
import BalanceScreen from "./src/screens/BalanceScreen";
import OrderPaymentScreen from "./src/screens/OrderPaymentScreen";
// Panel ekranlari (rol asosida — 4-bosqich)
import AdminHomeScreen from "./src/screens/panels/AdminHomeScreen";
import AdminProductsScreen from "./src/screens/panels/AdminProductsScreen";
import AdminProductEditScreen from "./src/screens/panels/AdminProductEditScreen";
import AdminOrdersScreen from "./src/screens/panels/AdminOrdersScreen";
import AdminPromoScreen from "./src/screens/panels/AdminPromoScreen";
import MealsScreen from "./src/screens/MealsScreen";
import BecomeSellerScreen from "./src/screens/BecomeSellerScreen";
import RulesScreen from "./src/screens/RulesScreen";
import SuperAdminHomeScreen from "./src/screens/panels/SuperAdminHomeScreen";
import KuryerHomeScreen from "./src/screens/panels/KuryerHomeScreen";
import AdminStoreSettingsScreen from "./src/screens/panels/AdminStoreSettingsScreen";
import AdminZonesScreen from "./src/screens/panels/AdminZonesScreen";
import AdminPickupPointsScreen from "./src/screens/panels/AdminPickupPointsScreen";

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();
const Root = createNativeStackNavigator();
export const navigationRef = createNavigationContainerRef();

// Push bosilganда tegishli ekranga o'tish (Phase 5).
function handleNotificationNav(data: any) {
  if (!data || !navigationRef.isReady()) return;
  // Marshrutlar tiplanmagan — shuning uchun bitta joyda `any` bilan chaqiramiz.
  const nav = navigationRef as any;
  if (data.type === "order") nav.navigate("Main", { screen: "Buyurtmalar" });
  else if (data.type === "balance") nav.navigate("Main", { screen: "Profil" });
}

const stackScreenOptions = {
  headerTintColor: colors.brand,
  headerTitleStyle: { color: colors.text, fontWeight: "700" as const },
  headerStyle: { backgroundColor: colors.bg },
  headerShadowVisible: false,
  // Silliq, kutilgan o'tish (Android'da standart "fade"dan ko'ra tabiiyroq).
  animation: "slide_from_right" as const,
  animationDuration: 220,
  contentStyle: { backgroundColor: colors.bg },
};

function CatalogStack() {
  return (
    <Stack.Navigator screenOptions={stackScreenOptions}>
      <Stack.Screen name="Katalog" component={CatalogScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Product" component={ProductScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Store" component={StoreScreen} options={{ title: "Do‘kon" }} />
    </Stack.Navigator>
  );
}

function MealsStack() {
  return (
    <Stack.Navigator screenOptions={stackScreenOptions}>
      <Stack.Screen name="TaomlarHome" component={MealsScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Product" component={ProductScreen} options={{ headerShown: false }} />
    </Stack.Navigator>
  );
}

function MainTabs() {
  const { count } = useCart();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.bg,
          borderTopColor: colors.lineSoft,
          borderTopWidth: 1,
          height: 62,
          paddingBottom: 8,
          paddingTop: 8,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "700" },
        tabBarIcon: ({ color, size, focused }) => {
          // Faol bo'lganda to'ldirilgan ikonka — joriy bo'lim aniq ko'rinsin.
          const map: Record<string, [keyof typeof Ionicons.glyphMap, keyof typeof Ionicons.glyphMap]> = {
            KatalogTab: ["storefront", "storefront-outline"],
            TaomlarTab: ["restaurant", "restaurant-outline"],
            Savat: ["bag", "bag-outline"],
            Buyurtmalar: ["cube", "cube-outline"],
            Profil: ["person-circle", "person-circle-outline"],
          };
          const juft = map[route.name];
          const nomi = juft ? (focused ? juft[0] : juft[1]) : "ellipse";
          return <Ionicons name={nomi} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="KatalogTab" component={CatalogStack} options={{ title: "Katalog" }} />
      <Tab.Screen name="TaomlarTab" component={MealsStack} options={{ title: "Taomlar" }} />
      <Tab.Screen name="Savat" component={CartScreen} options={{ tabBarBadge: count || undefined }} />
      <Tab.Screen name="Buyurtmalar" component={OrdersScreen} />
      <Tab.Screen name="Profil" component={BalanceScreen} />
    </Tab.Navigator>
  );
}

function RootNav() {
  const { loading } = useAuth();
  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg }}>
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }
  // Katalog va savat mehmonlar uchun ham ochiq. Himoyalangan amallar login so‘raydi.
  return (
    <Root.Navigator screenOptions={stackScreenOptions}>
      <Root.Screen name="Main" component={MainTabs} options={{ headerShown: false }} />
      <Root.Screen name="Login" component={LoginScreen} options={{ title: "Telegram orqali kirish" }} />
      <Root.Screen name="OrderPayment" component={OrderPaymentScreen} options={{ title: "Buyurtma to‘lovi" }} />
      <Root.Screen name="BecomeSeller" component={BecomeSellerScreen} options={{ title: "Sotuvchi bo‘lish" }} />
      <Root.Screen name="Rules" component={RulesScreen} options={{ title: "Foydalanish qoidalari" }} />
      <Root.Screen name="AdminHome" component={AdminHomeScreen} options={{ title: "Do‘kon boshqaruvi" }} />
      <Root.Screen name="AdminProducts" component={AdminProductsScreen} options={{ title: "Mahsulotlar" }} />
      <Root.Screen name="AdminProductEdit" component={AdminProductEditScreen} options={{ title: "Mahsulot" }} />
      <Root.Screen name="AdminOrders" component={AdminOrdersScreen} options={{ title: "Buyurtmalar" }} />
      <Root.Screen name="AdminPromo" component={AdminPromoScreen} options={{ title: "Promo kod" }} />
      <Root.Screen name="AdminStoreSettings" component={AdminStoreSettingsScreen} options={{ title: "Do‘kon sozlamalari" }} />
      <Root.Screen name="AdminZones" component={AdminZonesScreen} options={{ title: "Yetkazish hududlari" }} />
      <Root.Screen name="AdminPickupPoints" component={AdminPickupPointsScreen} options={{ title: "Olib ketish punktlari" }} />
      <Root.Screen name="SuperAdminHome" component={SuperAdminHomeScreen} options={{ title: "Superadmin paneli" }} />
      <Root.Screen name="KuryerHome" component={KuryerHomeScreen} options={{ title: "Kuryer paneli" }} />
    </Root.Navigator>
  );
}

export default function App() {
  // Ilova ochilganda yangilanishni tekshiradi va o'zi qo'llaydi (OTA).
  useOtaUpdate();

  useEffect(() => {
    // Foydalanuvchi push'ни bosганда tegishli ekranга o'tamiz.
    const sub = Notifications.addNotificationResponseReceivedListener((resp) => {
      handleNotificationNav(resp.notification.request.content.data);
    });
    // Ilova push orqali ochilган bo'lsa.
    Notifications.getLastNotificationResponseAsync().then((resp) => {
      if (resp) handleNotificationNav(resp.notification.request.content.data);
    });
    return () => sub.remove();
  }, []);

  return (
    // Xato bo'lsa oq ekran emas, tushunarli xabar ko'rsatiladi.
    <ErrorBoundary>
      <PromptProvider>
       <ChooserProvider>
        <AuthProvider>
          <CartProvider>
            <NavigationContainer ref={navigationRef}>
              <StatusBar style="dark" />
              <RootNav />
            </NavigationContainer>
          </CartProvider>
        </AuthProvider>
       </ChooserProvider>
      </PromptProvider>
    </ErrorBoundary>
  );
}
