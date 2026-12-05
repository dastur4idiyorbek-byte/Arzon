import React, { useEffect, useRef, useState } from "react";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import { NavigationContainer, createNavigationContainerRef } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Ionicons } from "./src/ui/Ikonka";

import { colors } from "./src/theme";
import { AuthProvider, useAuth } from "./src/auth/AuthContext";
import { CartProvider, useCart } from "./src/cart/CartContext";
import { PromptProvider } from "./src/ui/Prompt";
import { ChooserProvider } from "./src/ui/Chooser";
import ErrorBoundary from "./src/ui/ErrorBoundary";
import { UygonishEkrani } from "./src/ui/UygonishEkrani";
import { serverTayyor } from "./src/server";
import { useOtaUpdate } from "./src/useOtaUpdate";
import LoginScreen from "./src/screens/LoginScreen";
import CatalogScreen from "./src/screens/CatalogScreen";
import MealsScreen from "./src/screens/MealsScreen";
import StoreScreen from "./src/screens/StoreScreen";
import ProductScreen from "./src/screens/ProductScreen";
import CartScreen from "./src/screens/CartScreen";
import OrdersScreen from "./src/screens/OrdersScreen";
import ProfileScreen from "./src/screens/ProfileScreen";
import OrderPaymentScreen from "./src/screens/OrderPaymentScreen";
import BecomeSellerScreen from "./src/screens/BecomeSellerScreen";
import RulesScreen from "./src/screens/RulesScreen";
import SettingsScreen from "./src/screens/SettingsScreen";
import EditProfileScreen from "./src/screens/EditProfileScreen";
import AboutScreen from "./src/screens/AboutScreen";
// Panel ekranlari (rol asosida)
import AdminHomeScreen from "./src/screens/panels/AdminHomeScreen";
import AdminProfileScreen from "./src/screens/panels/AdminProfileScreen";
import AdminPaymentsScreen from "./src/screens/panels/AdminPaymentsScreen";
import AdminDeliveryScreen from "./src/screens/panels/AdminDeliveryScreen";
import AdminProductsScreen from "./src/screens/panels/AdminProductsScreen";
import AdminProductEditScreen from "./src/screens/panels/AdminProductEditScreen";
import AdminOrdersScreen from "./src/screens/panels/AdminOrdersScreen";
import AdminVerifyScreen from "./src/screens/panels/AdminVerifyScreen";
import AdminPickupsScreen from "./src/screens/panels/AdminPickupsScreen";
import AdminStatsScreen from "./src/screens/panels/AdminStatsScreen";
import AdminPromoScreen from "./src/screens/panels/AdminPromoScreen";
import AdminAksiyaScreen from "./src/screens/panels/AdminAksiyaScreen";
import SuperAdminHomeScreen from "./src/screens/panels/SuperAdminHomeScreen";
import KuryerHomeScreen from "./src/screens/panels/KuryerHomeScreen";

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
  // Sotuvchiga: chek keldi / buyurtmalar kutyapti → do'kon buyurtmalari.
  else if (data.type === "super_admin") nav.navigate("SuperAdminHome");
  else if (data.type === "store_orders" && data.store_id) nav.navigate("AdminOrders", { storeId: Number(data.store_id) });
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
      <Stack.Screen name="Store" component={StoreScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Product" component={ProductScreen} options={{ headerShown: false }} />
    </Stack.Navigator>
  );
}

function MealsStack() {
  return (
    <Stack.Navigator screenOptions={stackScreenOptions}>
      <Stack.Screen name="Taomlar" component={MealsScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Store" component={StoreScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Product" component={ProductScreen} options={{ headerShown: false }} />
    </Stack.Navigator>
  );
}

function MainTabs() {
  const { count } = useCart();
  const { user } = useAuth();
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
            Buyurtmalar: ["receipt", "receipt-outline"],
            Profil: ["person-circle", "person-circle-outline"],
          };
          const juft = map[route.name];
          const nomi = juft ? (focused ? juft[0] : juft[1]) : "ellipse";
          // juft: ikkala holat rasmi bo'lsagina brend ikonkasi, aks holda ikkalasi ham standart (aralash bo'lmasin).
          return <Ionicons name={nomi} juft={juft ? (focused ? juft[1] : juft[0]) : undefined} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="KatalogTab" component={CatalogStack} options={{ title: "Katalog" }} />
      <Tab.Screen name="TaomlarTab" component={MealsStack} options={{ title: "Taomlar" }} />
      <Tab.Screen name="Savat" component={CartScreen} options={{ tabBarBadge: count || undefined }} />
      <Tab.Screen name="Buyurtmalar" component={OrdersScreen} />
      <Tab.Screen
        name="Profil"
        component={ProfileScreen}
        listeners={({ navigation }) => ({
          // Mehmon profilga kirmoqchi bo'lsa — Login ekrani ochiladi.
          tabPress: (e) => {
            if (!user) {
              e.preventDefault();
              (navigation as any).navigate("Login");
            }
          },
        })}
      />
    </Tab.Navigator>
  );
}

function RootNav() {
  const { loading } = useAuth();
  // Render bepul serveri uxlagan bo'lsa — uyg'onguncha logotip animatsiyasi (oddiy «zagruzka» o'rniga).
  const [server, setServer] = useState(false);
  const [animatsiya, setAnimatsiya] = useState(true);
  useEffect(() => { serverTayyor.then(() => setServer(true)); }, []);
  const tayyor = server && !loading;
  return (
    <>
      {tayyor && <Ilova />}
      {animatsiya && <UygonishEkrani tayyor={tayyor} onTugadi={() => setAnimatsiya(false)} />}
    </>
  );
}

function Ilova() {
  // Mehmon rejimi: ilova darhol MainTabs (Katalog) bilan ochiladi.
  return (
    <Root.Navigator screenOptions={stackScreenOptions}>
      <Root.Screen name="Main" component={MainTabs} options={{ headerShown: false }} />
      <Root.Screen name="Login" component={LoginScreen} options={{ title: "Kirish", presentation: "modal" }} />
      <Root.Screen name="OrderPayment" component={OrderPaymentScreen} options={{ title: "Buyurtma to'lovi" }} />
      <Root.Screen name="BecomeSeller" component={BecomeSellerScreen} options={{ title: "🏪 Sotuvchi bo'lish" }} />
      <Root.Screen name="Rules" component={RulesScreen} options={{ title: "Foydalanish shartlari" }} />
      <Root.Screen name="Settings" component={SettingsScreen} options={{ title: "⚙️ Sozlamalar" }} />
      <Root.Screen name="EditProfile" component={EditProfileScreen} options={{ title: "Profilni tahrirlash" }} />
      <Root.Screen name="About" component={AboutScreen} options={{ title: "Ilova haqida" }} />
      {/* Do'kon paneli */}
      <Root.Screen name="AdminHome" component={AdminHomeScreen} options={{ title: "Magazin boshqaruvi" }} />
      <Root.Screen name="AdminProfile" component={AdminProfileScreen} options={{ title: "Do'kon profili" }} />
      <Root.Screen name="AdminPayments" component={AdminPaymentsScreen} options={{ title: "To'lov usullarim" }} />
      <Root.Screen name="AdminDelivery" component={AdminDeliveryScreen} options={{ title: "Yetkazish sozlamasi" }} />
      <Root.Screen name="AdminProducts" component={AdminProductsScreen} options={{ title: "Mahsulotlar" }} />
      <Root.Screen name="AdminProductEdit" component={AdminProductEditScreen} options={{ title: "Mahsulot" }} />
      <Root.Screen name="AdminOrders" component={AdminOrdersScreen} options={{ title: "Buyurtmalar" }} />
      <Root.Screen name="AdminVerify" component={AdminVerifyScreen} options={{ title: "Punktda kod tekshirish" }} />
      <Root.Screen name="AdminPickups" component={AdminPickupsScreen} options={{ title: "Punktlar" }} />
      <Root.Screen name="AdminPromo" component={AdminPromoScreen} options={{ title: "Promo kodlar" }} />
      <Root.Screen name="AdminAksiya" component={AdminAksiyaScreen} options={{ title: "🎁 Sovg'a aksiyasi" }} />
      <Root.Screen name="AdminStats" component={AdminStatsScreen} options={{ title: "Statistika" }} />
      {/* Yagona super-admin paneli */}
      <Root.Screen name="SuperAdminHome" component={SuperAdminHomeScreen} options={{ title: "👑 Super-admin" }} />
      {/* Kuryer paneli */}
      <Root.Screen name="KuryerHome" component={KuryerHomeScreen} options={{ title: "🚚 Kuryer paneli" }} />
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
