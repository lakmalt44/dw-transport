/**
 * Gully Bowser & Wastewater Management System
 * Admin & Dispatcher Mobile Application (Android / React Native)
 * Pilot: DW Transport (Ja-Ela Depot)
 */

import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  Alert,
  TextInput,
  Modal
} from 'react-native';

const API_BASE = 'http://localhost:3000/api';

export default function AdminMobileApp() {
  const [metrics, setMetrics] = useState({
    activeJobsCount: 0,
    completedJobsToday: 0,
    totalRevenueTodayLkr: 0,
    totalLitersPumpedToday: 0,
    activeVehiclesCount: 0,
    outstandingDebtLkr: 0
  });

  const [jobs, setJobs] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [tanks, setTanks] = useState([]);
  const [handovers, setHandovers] = useState([]);
  const [activeTab, setActiveTab] = useState('dashboard'); // dashboard | dispatch | fleet | handovers
  const [accessToken, setAccessToken] = useState(null);

  // Dispatch modal
  const [showDispatchModal, setShowDispatchModal] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState('');
  const [selectedVehicle, setSelectedVehicle] = useState('');
  const [selectedDriver, setSelectedDriver] = useState('');

  const authHeaders = () => {
    const h = { 'Content-Type': 'application/json' };
    if (accessToken) h.Authorization = `Bearer ${accessToken}`;
    return h;
  };

  useEffect(() => {
    fetchAll();
    const interval = setInterval(fetchAll, 4000);
    return () => clearInterval(interval);
  }, [accessToken]);

  const fetchAll = async () => {
    try {
      const opts = { headers: authHeaders() };
      const [resM, resJ, resV, resD, resC, resT, resH] = await Promise.all([
        fetch(`${API_BASE}/metrics`, opts).then(r => (r.ok ? r.json() : null)),
        fetch(`${API_BASE}/jobs`, opts).then(r => (r.ok ? r.json() : null)),
        fetch(`${API_BASE}/vehicles`, opts).then(r => (r.ok ? r.json() : null)),
        fetch(`${API_BASE}/drivers`, opts).then(r => (r.ok ? r.json() : null)),
        fetch(`${API_BASE}/customers`, opts).then(r => (r.ok ? r.json() : null)),
        fetch(`${API_BASE}/stock-tanks`, opts).then(r => (r.ok ? r.json() : null)),
        fetch(`${API_BASE}/handovers`, opts).then(r => (r.ok ? r.json() : null))
      ]);

      if (resM) setMetrics(resM);
      if (resJ) setJobs(resJ);
      if (resV) setVehicles(resV);
      if (resD) setDrivers(resD);
      if (resC) setCustomers(resC);
      if (resT) setTanks(resT);
      if (resH) setHandovers(resH);
    } catch (e) {
      // Network unreachable
    }
  };

  const getCustomer = (id) => customers.find(c => c.id === id) || { name: 'Customer', serviceAddress: '' };
  const getDriver = (id) => drivers.find(d => d.id === id) || { callingName: 'Driver' };
  const getVehicle = (id) => vehicles.find(v => v.id === id) || { registrationNumber: 'WP-XXX-0000' };

  const handleVerifyHandover = async (id) => {
    try {
      const res = await fetch(`${API_BASE}/handovers/verify`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ handoverId: id })
      });
      if (res.ok) {
        Alert.alert('Verified', 'Driver cash handover verified and recorded in company ledger.');
        await fetchAll();
      } else {
        const errBody = await res.json().catch(() => ({}));
        Alert.alert('Error', errBody.error || `Verification failed (${res.status})`);
      }
    } catch (e) {
      Alert.alert('Error', 'Verification failed');
    }
  };

  const handleCreateDispatch = async () => {
    if (!selectedCustomer || !selectedVehicle || !selectedDriver) {
      Alert.alert('Validation Error', 'Please select customer, bowser vehicle, and driver.');
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/jobs`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          customerId: selectedCustomer,
          vehicleId: selectedVehicle,
          driverId: selectedDriver
        })
      });
      if (res.ok) {
        Alert.alert('Dispatched', 'Bowser dispatch assigned and broadcast to driver mobile.');
        setShowDispatchModal(false);
        await fetchAll();
      } else {
        const errBody = await res.json().catch(() => ({}));
        Alert.alert('Error', errBody.error || `Dispatch failed (${res.status})`);
      }
    } catch (e) {
      Alert.alert('Error', 'Dispatch failed');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1e3a8a" />

      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerBrand}>Gully Bowser & Wastewater</Text>
          <Text style={styles.headerTitle}>DW Transport — Operations Exec</Text>
          <Text style={styles.headerSub}>Manager: Suneth Bandara (Ja-Ela)</Text>
        </View>
        <TouchableOpacity style={styles.refreshBtn} onPress={fetchAll}>
          <Text style={styles.refreshBtnText}>🔄 Refresh</Text>
        </TouchableOpacity>
      </View>

      {/* Tabs */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'dashboard' && styles.tabItemActive]}
          onPress={() => setActiveTab('dashboard')}
        >
          <Text style={[styles.tabText, activeTab === 'dashboard' && styles.tabTextActive]}>📊 Executive</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'dispatch' && styles.tabItemActive]}
          onPress={() => setActiveTab('dispatch')}
        >
          <Text style={[styles.tabText, activeTab === 'dispatch' && styles.tabTextActive]}>📋 Dispatches</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'fleet' && styles.tabItemActive]}
          onPress={() => setActiveTab('fleet')}
        >
          <Text style={[styles.tabText, activeTab === 'fleet' && styles.tabTextActive]}>⛽ Bowsers & Tanks</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'handovers' && styles.tabItemActive]}
          onPress={() => setActiveTab('handovers')}
        >
          <Text style={[styles.tabText, activeTab === 'handovers' && styles.tabTextActive]}>💰 Handovers</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content}>
        {/* VIEW 1: DASHBOARD */}
        {activeTab === 'dashboard' && (
          <View>
            <View style={styles.kpiGrid}>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiLabel}>ACTIVE DISPATCHES</Text>
                <Text style={styles.kpiVal}>{metrics.activeJobsCount}</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiLabel}>COMPLETED TODAY</Text>
                <Text style={styles.kpiVal}>{metrics.completedJobsToday}</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiLabel}>TODAY REVENUE</Text>
                <Text style={[styles.kpiVal, { color: '#059669', fontSize: 16 }]}>
                  LKR {Number(metrics.totalRevenueTodayLkr || 0).toLocaleString()}
                </Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiLabel}>SLUDGE DISCHARGED</Text>
                <Text style={styles.kpiVal}>{(metrics.totalLitersPumpedToday || 0).toLocaleString()} L</Text>
              </View>
            </View>

            <TouchableOpacity style={styles.quickDispatchBtn} onPress={() => setShowDispatchModal(true)}>
              <Text style={styles.quickDispatchText}>+ Quick Dispatch Bowser</Text>
            </TouchableOpacity>

            <Text style={styles.sectionTitle}>Live Fleet Status</Text>
            {vehicles.map(v => {
              const d = getDriver(v.assignedDriverId);
              return (
                <View key={v.id} style={styles.card}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontWeight: 'bold', fontSize: 15, color: '#1e3a8a' }}>{v.registrationNumber}</Text>
                    <Text style={{ color: '#059669', fontWeight: 'bold', fontSize: 12 }}>{v.tankCapacityLiters}L Tank</Text>
                  </View>
                  <Text style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                    Driver: {d.fullName} | Odo: {v.currentOdometerKm} KM
                  </Text>
                </View>
              );
            })}
          </View>
        )}

        {/* VIEW 2: DISPATCHES */}
        {activeTab === 'dispatch' && (
          <View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={styles.sectionTitle}>Active Operations Queue</Text>
              <TouchableOpacity style={styles.smBtn} onPress={() => setShowDispatchModal(true)}>
                <Text style={styles.smBtnText}>+ New Dispatch</Text>
              </TouchableOpacity>
            </View>

            {jobs.map(j => {
              const c = getCustomer(j.customerId);
              const v = getVehicle(j.vehicleId);
              const d = getDriver(j.driverId);
              return (
                <View key={j.id} style={styles.card}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                    <Text style={{ fontWeight: 'bold', color: '#1e3a8a' }}>{j.jobNumber}</Text>
                    <View style={[styles.badge, styles[`badge_${j.serviceStatus}`]]}>
                      <Text style={styles.badgeText}>{j.serviceStatus.toUpperCase()}</Text>
                    </View>
                  </View>
                  <Text style={{ fontWeight: 'bold', fontSize: 14 }}>{c.name}</Text>
                  <Text style={{ fontSize: 11, color: '#475569' }}>📍 {c.serviceAddress}</Text>
                  <View style={{ marginTop: 8, paddingTop: 6, borderTopWidth: 1, borderColor: '#f1f5f9', flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: 11, color: '#334155' }}>Bowser: {v.registrationNumber}</Text>
                    <Text style={{ fontSize: 11, color: '#334155' }}>Driver: {d.callingName}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* VIEW 3: FLEET & TANKS */}
        {activeTab === 'fleet' && (
          <View>
            <Text style={styles.sectionTitle}>Yard Stock Holding Tanks (Ja-Ela)</Text>
            {tanks.map(t => {
              const pct = Math.round((t.currentVolumeLiters / t.maxCapacityLiters) * 100);
              return (
                <View key={t.id} style={styles.card}>
                  <Text style={{ fontWeight: 'bold', fontSize: 14 }}>{t.tankName} ({t.tankCode})</Text>
                  <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                    Volume: {t.currentVolumeLiters.toLocaleString()}L / {t.maxCapacityLiters.toLocaleString()}L ({pct}%)
                  </Text>
                  <View style={{ height: 8, backgroundColor: '#e2e8f0', borderRadius: 4, marginTop: 8, overflow: 'hidden' }}>
                    <View style={{ width: `${pct}%`, height: '100%', backgroundColor: pct > 80 ? '#dc2626' : '#059669' }} />
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* VIEW 4: HANDOVERS */}
        {activeTab === 'handovers' && (
          <View>
            <Text style={styles.sectionTitle}>Driver Cash Handover Approval</Text>
            {handovers.map(h => {
              const d = getDriver(h.driverId);
              return (
                <View key={h.id} style={styles.card}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontWeight: 'bold', color: '#1e3a8a' }}>{h.handoverNumber}</Text>
                    <Text style={{ fontWeight: 'bold', fontSize: 14, color: '#059669' }}>
                      LKR {Number(h.netCashHandedOverLkr).toLocaleString()}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                    Driver: {d.callingName} | Shift: {h.shiftDate}
                  </Text>
                  <View style={{ marginTop: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ fontSize: 11, fontWeight: 'bold', color: h.verificationStatus === 'verified' ? '#059669' : '#d97706' }}>
                      Status: {h.verificationStatus.toUpperCase()}
                    </Text>
                    {h.verificationStatus === 'pending' ? (
                      <TouchableOpacity style={styles.verifyBtn} onPress={() => handleVerifyHandover(h.id)}>
                        <Text style={styles.verifyBtnText}>✔ Verify Cash</Text>
                      </TouchableOpacity>
                    ) : (
                      <Text style={{ fontSize: 11, color: '#059669' }}>Accepted into Ledger</Text>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* DISPATCH MODAL */}
      <Modal visible={showDispatchModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Quick Bowser Dispatch</Text>

            <Text style={styles.inputLabel}>Select Customer:</Text>
            <ScrollView style={{ maxHeight: 120, marginBottom: 10 }}>
              {customers.map(c => (
                <TouchableOpacity
                  key={c.id}
                  style={[styles.pickerItem, selectedCustomer === c.id && styles.pickerItemActive]}
                  onPress={() => setSelectedCustomer(c.id)}
                >
                  <Text style={[styles.pickerText, selectedCustomer === c.id && styles.pickerTextActive]}>
                    {c.name} ({c.city})
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={styles.inputLabel}>Select Bowser:</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              {vehicles.map(v => (
                <TouchableOpacity
                  key={v.id}
                  style={[styles.pillBtn, selectedVehicle === v.id && styles.pillBtnActive]}
                  onPress={() => {
                    setSelectedVehicle(v.id);
                    if (v.assignedDriverId) setSelectedDriver(v.assignedDriverId);
                  }}
                >
                  <Text style={[styles.pillText, selectedVehicle === v.id && styles.pillTextActive]}>
                    {v.registrationNumber}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLabel}>Select Driver:</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
              {drivers.map(d => (
                <TouchableOpacity
                  key={d.id}
                  style={[styles.pillBtn, selectedDriver === d.id && styles.pillBtnActive]}
                  onPress={() => setSelectedDriver(d.id)}
                >
                  <Text style={[styles.pillText, selectedDriver === d.id && styles.pillTextActive]}>
                    {d.callingName}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowDispatchModal(false)}>
                <Text style={{ color: '#64748b', fontWeight: 'bold' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.dispatchSubmitBtn} onPress={handleCreateDispatch}>
                <Text style={{ color: '#ffffff', fontWeight: 'bold' }}>Dispatch Job</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  header: {
    backgroundColor: '#1e3a8a',
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  headerBrand: { color: '#93c5fd', fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  headerTitle: { color: '#ffffff', fontSize: 17, fontWeight: 'bold' },
  headerSub: { color: '#bfdbfe', fontSize: 11 },
  refreshBtn: { backgroundColor: '#1e40af', paddingVertical: 5, paddingHorizontal: 10, borderRadius: 12 },
  refreshBtnText: { color: '#ffffff', fontSize: 11, fontWeight: '600' },
  tabBar: { flexDirection: 'row', backgroundColor: '#ffffff', borderBottomWidth: 1, borderColor: '#e2e8f0' },
  tabItem: { flex: 1, paddingVertical: 10, alignItems: 'center', borderBottomWidth: 3, borderColor: 'transparent' },
  tabItemActive: { borderColor: '#1e3a8a' },
  tabText: { fontSize: 11, color: '#64748b', fontWeight: '600' },
  tabTextActive: { color: '#1e3a8a', fontWeight: 'bold' },
  content: { padding: 14 },
  sectionTitle: { fontSize: 14, fontWeight: 'bold', color: '#0f172a', marginBottom: 8 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  kpiBox: { width: '48%', backgroundColor: '#ffffff', padding: 12, borderRadius: 8, borderWidth: 1, borderColor: '#e2e8f0' },
  kpiLabel: { fontSize: 9, color: '#64748b', fontWeight: 'bold' },
  kpiVal: { fontSize: 18, fontWeight: 'bold', color: '#0f172a', marginTop: 2 },
  quickDispatchBtn: { backgroundColor: '#1e3a8a', paddingVertical: 12, borderRadius: 8, alignItems: 'center', marginBottom: 16 },
  quickDispatchText: { color: '#ffffff', fontWeight: 'bold', fontSize: 14 },
  card: { backgroundColor: '#ffffff', padding: 12, borderRadius: 8, marginBottom: 10, borderWidth: 1, borderColor: '#e2e8f0' },
  smBtn: { backgroundColor: '#1e3a8a', paddingVertical: 4, paddingHorizontal: 8, borderRadius: 4 },
  smBtnText: { color: '#ffffff', fontSize: 11, fontWeight: 'bold' },
  badge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8 },
  badgeText: { fontSize: 9, fontWeight: 'bold' },
  badge_scheduled: { backgroundColor: '#e0e7ff' },
  badge_en_route: { backgroundColor: '#fef3c7' },
  badge_on_site: { backgroundColor: '#e0f2fe' },
  badge_pumping: { backgroundColor: '#fed7aa' },
  badge_dumping: { backgroundColor: '#fbcfe8' },
  badge_completed: { backgroundColor: '#d1fae5' },
  verifyBtn: { backgroundColor: '#059669', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 4 },
  verifyBtnText: { color: '#ffffff', fontSize: 11, fontWeight: 'bold' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 16 },
  modalContent: { backgroundColor: '#ffffff', borderRadius: 12, padding: 16 },
  modalTitle: { fontSize: 16, fontWeight: 'bold', color: '#1e3a8a', marginBottom: 12 },
  inputLabel: { fontSize: 11, fontWeight: 'bold', color: '#475569', marginBottom: 4 },
  pickerItem: { paddingVertical: 6, paddingHorizontal: 8, borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 4, marginBottom: 4 },
  pickerItemActive: { backgroundColor: '#eff6ff', borderColor: '#3b82f6' },
  pickerText: { fontSize: 12, color: '#334155' },
  pickerTextActive: { color: '#1e3a8a', fontWeight: 'bold' },
  pillBtn: { flex: 1, paddingVertical: 8, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 6, alignItems: 'center' },
  pillBtnActive: { backgroundColor: '#1e3a8a', borderColor: '#1e3a8a' },
  pillText: { fontSize: 12, color: '#334155' },
  pillTextActive: { color: '#ffffff', fontWeight: 'bold' },
  cancelBtn: { paddingVertical: 8, paddingHorizontal: 12 },
  dispatchSubmitBtn: { backgroundColor: '#1e3a8a', paddingVertical: 8, paddingHorizontal: 16, borderRadius: 6 }
});
