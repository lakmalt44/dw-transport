/**
 * Gully Bowser & Wastewater Management System
 * Bowser Driver & Field Crew Mobile Application (Android / React Native)
 * Pilot: DW Transport (Ja-Ela Depot)
 */

import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  Alert,
  SafeAreaView,
  StatusBar,
  Modal
} from 'react-native';

const API_BASE = 'http://localhost:3000/api';

export default function DriverMobileApp() {
  const [drivers, setDrivers] = useState([
    {
      id: 'e0000000-0000-0000-0000-000000000001',
      fullName: 'Kamal Chaminda Perera',
      callingName: 'Kamal Perera',
      assignedVehicleReg: 'WP-DAF-7821',
      phone: '+94772345678'
    },
    {
      id: 'e0000000-0000-0000-0000-000000000002',
      fullName: 'Nimal Ranjith Silva',
      callingName: 'Nimal Silva',
      assignedVehicleReg: 'WP-LY-4490',
      phone: '+94773456789'
    }
  ]);

  const [activeDriverId, setActiveDriverId] = useState('e0000000-0000-0000-0000-000000000001');
  const [accessToken, setAccessToken] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [selectedJob, setSelectedJob] = useState(null);
  const [activeTab, setActiveTab] = useState('queue'); // queue | active | payments | profile

  // Workflow Modal state
  const [odometerKm, setOdometerKm] = useState('48255');
  const [litersPumped, setLitersPumped] = useState('5000');
  const [paymentAmount, setPaymentAmount] = useState('19000');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [photoPreview, setPhotoPreview] = useState(null);

  const authHeaders = () => {
    const h = { 'Content-Type': 'application/json' };
    if (accessToken) h.Authorization = `Bearer ${accessToken}`;
    return h;
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 4000);
    return () => clearInterval(interval);
  }, [activeDriverId, accessToken]);

  const fetchData = async () => {
    try {
      const opts = { headers: authHeaders() };
      const resDrivers = await fetch(`${API_BASE}/drivers`, opts).then(r => (r.ok ? r.json() : null));
      if (Array.isArray(resDrivers) && resDrivers.length > 0) {
        setDrivers(resDrivers);
      }
      const [resJobs, resCust] = await Promise.all([
        fetch(`${API_BASE}/jobs?driverId=${encodeURIComponent(activeDriverId)}`, opts).then(r => (r.ok ? r.json() : null)),
        fetch(`${API_BASE}/customers`, opts).then(r => (r.ok ? r.json() : null))
      ]);
      if (resJobs) setJobs(resJobs);
      if (resCust) setCustomers(resCust);
    } catch (e) {
      // Network unreachable
    }
  };

  const activeDriver = drivers.find(d => d.id === activeDriverId) || drivers[0];
  const driverJobs = jobs.filter(j => j.driverId === activeDriverId);
  const inProgressJob = driverJobs.find(j => j.serviceStatus !== 'completed' && j.serviceStatus !== 'scheduled');

  const getCustomer = (id) => customers.find(c => c.id === id) || { name: 'Customer', serviceAddress: '', primaryPhone: '' };

  // --- Step Workflow Actions ---
  const transitionStage = async (jobId, newStatus, extra = {}) => {
    try {
      const payload = {
        jobId,
        newStatus,
        odometerKm: parseInt(odometerKm || '48250', 10),
        ...extra
      };
      const res = await fetch(`${API_BASE}/jobs/transition`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        Alert.alert('Status Updated', `Trip status moved to: ${newStatus.toUpperCase()}`);
        await fetchData();
        if (newStatus === 'completed') {
          setSelectedJob(null);
        }
      } else {
        const errBody = await res.json().catch(() => ({}));
        Alert.alert('Error', errBody.error || `Failed (${res.status})`);
      }
    } catch (err) {
      Alert.alert('Error', 'Failed to communicate with operations server');
    }
  };

  const handleCapturePrePhoto = () => {
    const sample = 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=400&q=80';
    setPhotoPreview(sample);
    Alert.alert('Camera Capture', 'Pre-suction arrival photo captured!');
  };

  const handleCapturePostPhoto = () => {
    const sample = 'https://images.unsplash.com/photo-1581092335397-9583fe92d232?auto=format&fit=crop&w=400&q=80';
    setPhotoPreview(sample);
    Alert.alert('Camera Capture', 'Post-suction completion photo captured!');
  };

  const handleRecordPayment = async (job) => {
    if (!job) return;
    try {
      const res = await fetch(`${API_BASE}/payments`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          customerId: job.customerId,
          currentJobId: job.id,
          amountLkr: parseFloat(paymentAmount || '19000'),
          paymentMethod: paymentMethod,
          collectedByDriverId: activeDriverId
        })
      });
      if (res.ok) {
        Alert.alert('Payment Recorded', `Collected LKR ${parseFloat(paymentAmount).toLocaleString()} from customer.`);
        await fetchData();
      } else {
        const errBody = await res.json().catch(() => ({}));
        Alert.alert('Error', errBody.error || `Payment failed (${res.status})`);
      }
    } catch (err) {
      Alert.alert('Error', 'Payment recording failed');
    }
  };

  const handleSubmitHandover = async () => {
    try {
      const res = await fetch(`${API_BASE}/handovers`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          driverId: activeDriverId,
          amountLkr: 38000.0,
          shiftDate: new Date().toISOString().split('T')[0]
        })
      });
      if (res.ok) {
        Alert.alert('Handover Submitted', 'Shift cash handover submitted to Ja-Ela office for verification.');
        await fetchData();
      } else {
        const errBody = await res.json().catch(() => ({}));
        Alert.alert('Error', errBody.error || `Handover failed (${res.status})`);
      }
    } catch (e) {
      Alert.alert('Error', 'Handover submission failed');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0f766e" />

      {/* Driver Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerBrand}>DW Transport — Driver Crew</Text>
          <Text style={styles.headerTitle}>{activeDriver.callingName}</Text>
          <Text style={styles.headerSub}>Bowser: {activeDriver.assignedVehicleReg} (Ja-Ela)</Text>
        </View>
        <TouchableOpacity
          style={styles.switchButton}
          onPress={() => {
            const nextId = activeDriverId === drivers[0].id ? drivers[1].id : drivers[0].id;
            setActiveDriverId(nextId);
          }}
        >
          <Text style={styles.switchButtonText}>🔄 Switch</Text>
        </TouchableOpacity>
      </View>

      {/* Tab Bar */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'queue' && styles.tabItemActive]}
          onPress={() => setActiveTab('queue')}
        >
          <Text style={[styles.tabText, activeTab === 'queue' && styles.tabTextActive]}>📋 Jobs ({driverJobs.length})</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'active' && styles.tabItemActive]}
          onPress={() => setActiveTab('active')}
        >
          <Text style={[styles.tabText, activeTab === 'active' && styles.tabTextActive]}>
            🚛 Active Trip {inProgressJob ? '●' : ''}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'payments' && styles.tabItemActive]}
          onPress={() => setActiveTab('payments')}
        >
          <Text style={[styles.tabText, activeTab === 'payments' && styles.tabTextActive]}>💰 Cash Handover</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content}>
        {/* VIEW 1: QUEUE */}
        {activeTab === 'queue' && (
          <View>
            <Text style={styles.sectionTitle}>Today's Assigned Dispatches</Text>
            {driverJobs.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>No trips assigned for today.</Text>
              </View>
            ) : (
              driverJobs.map(job => {
                const cust = getCustomer(job.customerId);
                return (
                  <View key={job.id} style={styles.jobCard}>
                    <View style={styles.jobCardHeader}>
                      <Text style={styles.jobNumber}>{job.jobNumber}</Text>
                      <View style={[styles.badge, styles[`badge_${job.serviceStatus}`]]}>
                        <Text style={styles.badgeText}>{job.serviceStatus.toUpperCase()}</Text>
                      </View>
                    </View>

                    <Text style={styles.customerName}>{cust.name}</Text>
                    <Text style={styles.customerAddress}>📍 {cust.serviceAddress}, {cust.city}</Text>
                    <Text style={styles.customerPhone}>📞 {cust.primaryPhone}</Text>

                    <View style={styles.jobFooter}>
                      <Text style={styles.turnSalary}>Turn Pay: LKR 1,000</Text>
                      <TouchableOpacity
                        style={styles.actionBtn}
                        onPress={() => {
                          setSelectedJob(job);
                          setActiveTab('active');
                        }}
                      >
                        <Text style={styles.actionBtnText}>Open Job Workflow ➔</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        )}

        {/* VIEW 2: ACTIVE TRIP WORKFLOW */}
        {activeTab === 'active' && (
          <View>
            {selectedJob || inProgressJob ? (
              (() => {
                const currentJob = selectedJob || inProgressJob;
                const cust = getCustomer(currentJob.customerId);
                return (
                  <View style={styles.workflowCard}>
                    <Text style={styles.workflowJobNumber}>{currentJob.jobNumber}</Text>
                    <Text style={styles.workflowCustomer}>{cust.name}</Text>
                    <Text style={styles.customerAddress}>{cust.serviceAddress}</Text>

                    {/* Progress Pipeline */}
                    <View style={styles.stepContainer}>
                      <Text style={styles.stepLabel}>CURRENT TRIP STATUS:</Text>
                      <Text style={styles.stepCurrent}>{currentJob.serviceStatus.toUpperCase()}</Text>
                    </View>

                    {/* Step Action Buttons */}
                    <View style={styles.actionWorkflowBox}>
                      {currentJob.serviceStatus === 'scheduled' && (
                        <TouchableOpacity
                          style={[styles.bigBtn, styles.btnStart]}
                          onPress={() => transitionStage(currentJob.id, 'en_route')}
                        >
                          <Text style={styles.bigBtnText}>🚀 START JOURNEY (EN ROUTE)</Text>
                        </TouchableOpacity>
                      )}

                      {currentJob.serviceStatus === 'en_route' && (
                        <View>
                          <TouchableOpacity
                            style={[styles.bigBtn, styles.btnArrive]}
                            onPress={() => {
                              handleCapturePrePhoto();
                              transitionStage(currentJob.id, 'on_site', {
                                preSuctionPhotoUrl: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=400&q=80'
                              });
                            }}
                          >
                            <Text style={styles.bigBtnText}>📍 ARRIVED AT SITE & PHOTO</Text>
                          </TouchableOpacity>
                        </View>
                      )}

                      {currentJob.serviceStatus === 'on_site' && (
                        <TouchableOpacity
                          style={[styles.bigBtn, styles.btnPump]}
                          onPress={() => transitionStage(currentJob.id, 'pumping')}
                        >
                          <Text style={styles.bigBtnText}>⚡ START SLUDGE SUCTION</Text>
                        </TouchableOpacity>
                      )}

                      {currentJob.serviceStatus === 'pumping' && (
                        <TouchableOpacity
                          style={[styles.bigBtn, styles.btnDump]}
                          onPress={() => transitionStage(currentJob.id, 'dumping')}
                        >
                          <Text style={styles.bigBtnText}>🚛 NAVIGATE TO DISPOSAL FACILITY</Text>
                        </TouchableOpacity>
                      )}

                      {currentJob.serviceStatus === 'dumping' && (
                        <View>
                          <View style={styles.inputGroup}>
                            <Text style={styles.inputLabel}>Liters Discharged:</Text>
                            <TextInput
                              style={styles.textInput}
                              value={litersPumped}
                              onChangeText={setLitersPumped}
                              keyboardType="numeric"
                            />
                          </View>

                          <View style={styles.inputGroup}>
                            <Text style={styles.inputLabel}>Current Bowser Odometer (KM):</Text>
                            <TextInput
                              style={styles.textInput}
                              value={odometerKm}
                              onChangeText={setOdometerKm}
                              keyboardType="numeric"
                            />
                          </View>

                          <TouchableOpacity
                            style={[styles.bigBtn, styles.btnPhoto]}
                            onPress={handleCapturePostPhoto}
                          >
                            <Text style={styles.bigBtnText}>📷 CAPTURE COMPLETION PHOTO</Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[styles.bigBtn, styles.btnComplete]}
                            onPress={() => transitionStage(currentJob.id, 'completed', {
                              litersPumped: parseInt(litersPumped || '5000', 10),
                              postSuctionPhotoUrl: 'https://images.unsplash.com/photo-1581092335397-9583fe92d232?auto=format&fit=crop&w=400&q=80'
                            })}
                          >
                            <Text style={styles.bigBtnText}>✔ COMPLETE JOB & CREDIT TURN PAY</Text>
                          </TouchableOpacity>
                        </View>
                      )}

                      {currentJob.serviceStatus === 'completed' && (
                        <View style={styles.completedNotice}>
                          <Text style={styles.completedNoticeText}>✔ JOB COMPLETE — LKR 1,000 Credited to Driver</Text>
                        </View>
                      )}
                    </View>

                    {/* On-Site Payment Section */}
                    <View style={styles.paymentBox}>
                      <Text style={styles.paymentBoxTitle}>💵 Collect Payment On Site</Text>
                      <View style={styles.inputGroup}>
                        <Text style={styles.inputLabel}>Amount Collected (LKR):</Text>
                        <TextInput
                          style={styles.textInput}
                          value={paymentAmount}
                          onChangeText={setPaymentAmount}
                          keyboardType="numeric"
                        />
                      </View>

                      <View style={styles.methodRow}>
                        <TouchableOpacity
                          style={[styles.methodBtn, paymentMethod === 'cash' && styles.methodBtnActive]}
                          onPress={() => setPaymentMethod('cash')}
                        >
                          <Text style={styles.methodBtnText}>Cash</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.methodBtn, paymentMethod === 'bank_transfer' && styles.methodBtnActive]}
                          onPress={() => setPaymentMethod('bank_transfer')}
                        >
                          <Text style={styles.methodBtnText}>Transfer</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.methodBtn, paymentMethod === 'cheque' && styles.methodBtnActive]}
                          onPress={() => setPaymentMethod('cheque')}
                        >
                          <Text style={styles.methodBtnText}>Cheque</Text>
                        </TouchableOpacity>
                      </View>

                      <TouchableOpacity
                        style={styles.collectBtn}
                        onPress={() => handleRecordPayment(currentJob)}
                      >
                        <Text style={styles.collectBtnText}>Record Payment Receipt</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })()
            ) : (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>No active job in progress. Select a job from the queue.</Text>
              </View>
            )}
          </View>
        )}

        {/* VIEW 3: CASH HANDOVER */}
        {activeTab === 'payments' && (
          <View>
            <Text style={styles.sectionTitle}>Shift Collections & Office Handover</Text>
            <View style={styles.handoverCard}>
              <Text style={styles.handoverTitle}>Driver: {activeDriver.callingName}</Text>
              <Text style={styles.handoverDate}>Shift Date: {new Date().toISOString().split('T')[0]}</Text>

              <View style={styles.handoverAmountBox}>
                <Text style={styles.handoverAmountLabel}>Total Cash Collected Today</Text>
                <Text style={styles.handoverAmount}>LKR 38,000.00</Text>
              </View>

              <TouchableOpacity
                style={styles.submitHandoverBtn}
                onPress={handleSubmitHandover}
              >
                <Text style={styles.submitHandoverText}>Submit Cash Handover to Office</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  header: {
    backgroundColor: '#0f766e',
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  headerBrand: { color: '#99f6e4', fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  headerTitle: { color: '#ffffff', fontSize: 18, fontWeight: 'bold' },
  headerSub: { color: '#ccfbf1', fontSize: 12 },
  switchButton: { backgroundColor: '#115e59', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 16 },
  switchButtonText: { color: '#ffffff', fontSize: 12, fontWeight: '600' },
  tabBar: { flexDirection: 'row', backgroundColor: '#ffffff', borderBottomWidth: 1, borderColor: '#e2e8f0' },
  tabItem: { flex: 1, paddingVertical: 12, alignItems: 'center', borderBottomWidth: 3, borderColor: 'transparent' },
  tabItemActive: { borderColor: '#0f766e' },
  tabText: { fontSize: 13, color: '#64748b', fontWeight: '600' },
  tabTextActive: { color: '#0f766e', fontWeight: 'bold' },
  content: { padding: 16 },
  sectionTitle: { fontSize: 15, fontWeight: 'bold', color: '#0f172a', marginBottom: 12 },
  jobCard: { backgroundColor: '#ffffff', borderRadius: 8, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: '#e2e8f0', elevation: 2 },
  jobCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  jobNumber: { fontSize: 14, fontWeight: 'bold', color: '#0f766e' },
  customerName: { fontSize: 15, fontWeight: 'bold', color: '#0f172a' },
  customerAddress: { fontSize: 12, color: '#475569', marginTop: 4 },
  customerPhone: { fontSize: 12, color: '#0284c7', marginTop: 2 },
  jobFooter: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderColor: '#f1f5f9', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  turnSalary: { fontSize: 12, color: '#059669', fontWeight: 'bold' },
  actionBtn: { backgroundColor: '#0f766e', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 6 },
  actionBtnText: { color: '#ffffff', fontSize: 12, fontWeight: 'bold' },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  badgeText: { fontSize: 10, fontWeight: 'bold' },
  badge_scheduled: { backgroundColor: '#e0e7ff' },
  badge_en_route: { backgroundColor: '#fef3c7' },
  badge_on_site: { backgroundColor: '#e0f2fe' },
  badge_pumping: { backgroundColor: '#fed7aa' },
  badge_dumping: { backgroundColor: '#fbcfe8' },
  badge_completed: { backgroundColor: '#d1fae5' },
  emptyCard: { backgroundColor: '#ffffff', padding: 30, borderRadius: 8, alignItems: 'center' },
  emptyText: { color: '#64748b', fontSize: 13 },
  workflowCard: { backgroundColor: '#ffffff', borderRadius: 8, padding: 16, borderWidth: 1, borderColor: '#e2e8f0', elevation: 3 },
  workflowJobNumber: { fontSize: 13, fontWeight: 'bold', color: '#0f766e' },
  workflowCustomer: { fontSize: 18, fontWeight: 'bold', color: '#0f172a', marginVertical: 4 },
  stepContainer: { backgroundColor: '#f8fafc', padding: 12, borderRadius: 6, marginVertical: 12, borderWidth: 1, borderColor: '#e2e8f0' },
  stepLabel: { fontSize: 11, color: '#64748b', fontWeight: 'bold' },
  stepCurrent: { fontSize: 16, fontWeight: 'bold', color: '#0f766e', marginTop: 2 },
  actionWorkflowBox: { marginVertical: 10 },
  bigBtn: { paddingVertical: 14, borderRadius: 8, alignItems: 'center', marginBottom: 10 },
  bigBtnText: { color: '#ffffff', fontSize: 14, fontWeight: 'bold' },
  btnStart: { backgroundColor: '#2563eb' },
  btnArrive: { backgroundColor: '#0284c7' },
  btnPump: { backgroundColor: '#d97706' },
  btnDump: { backgroundColor: '#9333ea' },
  btnPhoto: { backgroundColor: '#475569' },
  btnComplete: { backgroundColor: '#059669' },
  completedNotice: { backgroundColor: '#d1fae5', padding: 14, borderRadius: 6, alignItems: 'center' },
  completedNoticeText: { color: '#065f46', fontWeight: 'bold', fontSize: 14 },
  paymentBox: { marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderColor: '#e2e8f0' },
  paymentBoxTitle: { fontSize: 14, fontWeight: 'bold', color: '#0f172a', marginBottom: 8 },
  inputGroup: { marginBottom: 10 },
  inputLabel: { fontSize: 12, color: '#334155', fontWeight: '600', marginBottom: 4 },
  textInput: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 6, padding: 8, fontSize: 14 },
  methodRow: { flexDirection: 'row', gap: 8, marginVertical: 8 },
  methodBtn: { flex: 1, paddingVertical: 8, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 6, alignItems: 'center' },
  methodBtnActive: { backgroundColor: '#0f766e', borderColor: '#0f766e' },
  methodBtnText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  collectBtn: { backgroundColor: '#059669', paddingVertical: 10, borderRadius: 6, alignItems: 'center', marginTop: 6 },
  collectBtnText: { color: '#ffffff', fontSize: 13, fontWeight: 'bold' },
  handoverCard: { backgroundColor: '#ffffff', padding: 16, borderRadius: 8, borderWidth: 1, borderColor: '#e2e8f0' },
  handoverTitle: { fontSize: 16, fontWeight: 'bold', color: '#0f172a' },
  handoverDate: { fontSize: 12, color: '#64748b', marginTop: 2 },
  handoverAmountBox: { backgroundColor: '#f0fdf4', padding: 16, borderRadius: 6, marginVertical: 16, alignItems: 'center', borderWidth: 1, borderColor: '#bbf7d0' },
  handoverAmountLabel: { fontSize: 12, color: '#166534', fontWeight: '600' },
  handoverAmount: { fontSize: 24, fontWeight: 'bold', color: '#15803d', marginTop: 4 },
  submitHandoverBtn: { backgroundColor: '#0f766e', paddingVertical: 12, borderRadius: 6, alignItems: 'center' },
  submitHandoverText: { color: '#ffffff', fontSize: 14, fontWeight: 'bold' }
});
