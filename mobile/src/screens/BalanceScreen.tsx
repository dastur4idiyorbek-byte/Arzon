import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Alert, ScrollView, Share, TextInput, Modal } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius, spacing, font, shadow, border } from "../theme";
import { useAuth } from "../auth/AuthContext";
import { api, xatoMatni } from "../api";

const PANELS = [
  { role: "admin", screen: "AdminHome", label: "Do‘kon boshqaruvi", icon: "storefront-outline" as const, color: colors.store },
  { role: "super_admin", screen: "SuperAdminHome", label: "Superadmin boshqaruvi", icon: "shield-checkmark-outline" as const, color: colors.brand },
  { role: "kuryer", screen: "KuryerHome", label: "Kuryer paneli", icon: "bicycle-outline" as const, color: colors.info },
];

export default function BalanceScreen({ navigation }: any) {
  const { signOut, user, roles, refresh } = useAuth();
  const [editOpen, setEditOpen] = useState(false);
  const [ism, setIsm] = useState(user?.ism || "");
  const [tel, setTel] = useState(user?.tel || "");
  const [saving, setSaving] = useState(false);
  const myPanels = PANELS.filter(p => roles.includes(p.role));
  const arzonId = user?.arzon_id ?? user?.id;

  useEffect(() => { setIsm(user?.ism || ""); setTel(user?.tel || ""); }, [user?.ism, user?.tel]);

  async function saveProfile() {
    setSaving(true);
    const r = await api("/api/auth/me", { method: "PATCH", body: { ism: ism.trim(), tel: tel.trim() || null } });
    setSaving(false);
    if (!r.ok) { Alert.alert("Saqlanmadi", xatoMatni(r.status, r.data)); return; }
    await refresh();
    setEditOpen(false);
    Alert.alert("Saqlandi", "Profil ma’lumotlari yangilandi.");
  }

  async function shareId() {
    if (!arzonId) return;
    await Share.share({ message: `Mening ARZON ID: #${arzonId}` });
  }

  if (!user) return (
    <ScrollView contentContainerStyle={styles.guestPage}>
      <View style={styles.guestIcon}><Ionicons name="person-outline" size={34} color={colors.brand}/></View>
      <Text style={styles.title}>Shaxsiy kabinetingiz</Text>
      <Text style={styles.muted}>Buyurtmalarni kuzatish, profil ma’lumotlarini boshqarish va sotuvchi bo‘lish uchun Telegram orqali kiring.</Text>
      <TouchableOpacity style={styles.primary} onPress={() => navigation.navigate("Login")}><Ionicons name="logo-telegram" size={19} color="#fff"/><Text style={styles.primaryText}>Telegram orqali kirish</Text></TouchableOpacity>
      <TouchableOpacity style={styles.linkBtn} onPress={() => navigation.navigate("BecomeSeller")}><Text style={styles.linkText}>Sotuvchi bo‘lish haqida</Text></TouchableOpacity>
    </ScrollView>
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }}>
      <View style={styles.profileCard}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{(user.ism || user.telegram_username || "A").trim().charAt(0).toUpperCase()}</Text></View>
        <View style={{flex:1}}>
          <Text style={styles.ism}>{user.ism || "ARZON foydalanuvchisi"}</Text>
          {!!user.tel && <Text style={styles.tel}>{user.tel}</Text>}
          {!!user.telegram_username && <Text style={styles.tel}>@{user.telegram_username}</Text>}
          <Text style={styles.idSmall}>ARZON ID · #{arzonId}</Text>
        </View>
        <TouchableOpacity style={styles.iconButton} onPress={() => setEditOpen(true)}><Ionicons name="create-outline" size={21} color={colors.brand}/></TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.idCard} onPress={shareId} activeOpacity={0.75}>
        <View style={{flex:1}}><Text style={styles.idLabel}>Sizning ARZON ID</Text><Text style={styles.idValue}>#{arzonId}</Text><Text style={styles.idHint}>ID raqamingizni ulashing</Text></View>
        <Ionicons name="share-social-outline" size={21} color={colors.brand}/>
      </TouchableOpacity>

      <Text style={styles.section}>Shaxsiy bo‘lim</Text>
      <MenuRow icon="receipt-outline" title="Buyurtmalarim" onPress={() => navigation.navigate("Buyurtmalar")} />
      <MenuRow icon="storefront-outline" title="Sotuvchi bo‘lish" onPress={() => navigation.navigate("BecomeSeller")} />
      <MenuRow icon="document-text-outline" title="Foydalanish qoidalari" onPress={() => navigation.navigate("Rules")} />

      {myPanels.length > 0 && <>
        <Text style={styles.section}>Boshqaruv</Text>
        {myPanels.map(p => <MenuRow key={p.role} icon={p.icon} title={p.label} color={p.color} onPress={() => navigation.navigate(p.screen)} />)}
      </>}

      <TouchableOpacity style={styles.signOut} onPress={() => Alert.alert("Hisobdan chiqish", "Haqiqatan ham chiqmoqchimisiz?", [{text:"Bekor qilish",style:"cancel"},{text:"Chiqish",style:"destructive",onPress:signOut}])}>
        <Ionicons name="log-out-outline" size={19} color={colors.sale}/><Text style={styles.signOutText}>Hisobdan chiqish</Text>
      </TouchableOpacity>

      <Modal visible={editOpen} transparent animationType="slide" onRequestClose={() => setEditOpen(false)}>
        <View style={styles.modalBackdrop}><View style={styles.modalCard}>
          <Text style={styles.modalTitle}>Profilni tahrirlash</Text>
          <Text style={styles.fieldLabel}>Ism-familiya</Text><TextInput style={styles.input} value={ism} onChangeText={setIsm} placeholder="Ismingiz" placeholderTextColor={colors.textFaint}/>
          <Text style={styles.fieldLabel}>Telefon raqami</Text><TextInput style={styles.input} value={tel} onChangeText={setTel} placeholder="+998..." keyboardType="phone-pad" placeholderTextColor={colors.textFaint}/>
          <TouchableOpacity style={styles.primary} disabled={saving} onPress={saveProfile}><Text style={styles.primaryText}>{saving ? "Saqlanmoqda..." : "Saqlash"}</Text></TouchableOpacity>
          <TouchableOpacity style={styles.cancel} onPress={() => setEditOpen(false)}><Text style={styles.cancelText}>Bekor qilish</Text></TouchableOpacity>
        </View></View>
      </Modal>
    </ScrollView>
  );
}

function MenuRow({icon,title,onPress,color=colors.text}: {icon:any;title:string;onPress:()=>void;color?:string}) {
  return <TouchableOpacity style={styles.menuRow} onPress={onPress}><Ionicons name={icon} size={21} color={color}/><Text style={styles.menuTitle}>{title}</Text><Ionicons name="chevron-forward" size={18} color={colors.textFaint}/></TouchableOpacity>;
}

const styles = StyleSheet.create({
  container:{flex:1,backgroundColor:colors.bgSoft}, guestPage:{flexGrow:1,backgroundColor:colors.bgSoft,justifyContent:"center",alignItems:"center",padding:28},
  guestIcon:{width:76,height:76,borderRadius:26,backgroundColor:colors.brandSoft,alignItems:"center",justifyContent:"center",marginBottom:18},
  title:{fontSize:22,fontWeight:"900",color:colors.text,textAlign:"center"}, muted:{color:colors.textMuted,textAlign:"center",lineHeight:21,marginTop:10,marginBottom:22},
  profileCard:{backgroundColor:colors.bg,borderRadius:22,padding:17,flexDirection:"row",alignItems:"center",gap:13,...border.hair},
  avatar:{width:58,height:58,borderRadius:20,backgroundColor:colors.brandSoft,alignItems:"center",justifyContent:"center"},avatarText:{fontSize:24,fontWeight:"900",color:colors.brand},
  ism:{fontSize:17,fontWeight:"900",color:colors.text},tel:{fontSize:12,color:colors.textMuted,marginTop:3},idSmall:{fontSize:11,color:colors.brand,fontWeight:"700",marginTop:5},
  iconButton:{width:40,height:40,borderRadius:13,backgroundColor:colors.brandSoft,alignItems:"center",justifyContent:"center"},
  idCard:{marginTop:14,backgroundColor:colors.bg,borderRadius:18,padding:17,flexDirection:"row",alignItems:"center",...border.hair},
  idLabel:{fontSize:11,color:colors.textMuted},idValue:{fontSize:25,fontWeight:"900",color:colors.brand,marginTop:2},idHint:{fontSize:11,color:colors.textFaint,marginTop:1},
  section:{fontSize:15,fontWeight:"900",color:colors.text,marginTop:25,marginBottom:10},
  menuRow:{backgroundColor:colors.bg,borderRadius:15,padding:16,marginBottom:9,flexDirection:"row",alignItems:"center",gap:12,...border.hair},
  menuTitle:{flex:1,fontSize:14,fontWeight:"700",color:colors.text},signOut:{marginTop:25,backgroundColor:colors.saleSoft,borderRadius:14,padding:15,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:9},
  signOutText:{color:colors.sale,fontWeight:"800"},primary:{backgroundColor:colors.brand,borderRadius:14,minHeight:50,paddingHorizontal:18,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:9,width:"100%",...shadow.sm},
  primaryText:{color:"#fff",fontWeight:"800"},linkBtn:{padding:17},linkText:{color:colors.brand,fontWeight:"700"},
  modalBackdrop:{flex:1,backgroundColor:"rgba(15,17,21,0.45)",justifyContent:"flex-end"},modalCard:{backgroundColor:colors.bg,borderTopLeftRadius:24,borderTopRightRadius:24,padding:22,paddingBottom:32},
  modalTitle:{fontSize:19,fontWeight:"900",color:colors.text,marginBottom:18},fieldLabel:{fontSize:12,fontWeight:"800",color:colors.textMuted,marginBottom:6},
  input:{height:50,borderRadius:12,borderWidth:1,borderColor:colors.line,paddingHorizontal:14,color:colors.text,marginBottom:14},
  cancel:{alignItems:"center",padding:15},cancelText:{color:colors.textMuted,fontWeight:"700"}
});
