import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

const resources = {
  vi: {
    translation: {
      dashboardTitle: "BẢNG ĐIỀU KHIỂN TREO ACC",
      accounts: "Tài Khoản",
      online: "Đang Treo",
      offline: "Ngoại Tuyến",
      level: "Cấp Độ",
      beli: "Beli",
      fragments: "Fragments",
      sea: "Bản Đồ (Sea)",
      fruit: "Trái Ác Quỷ",
      fightingStyle: "Võ Thuật",
      sword: "Vũ Khí (Kiếm)",
      onlineTime: "Thời Gian Treo",
      farmingProgress: "Tiến Độ Cày",
      accessories: "Phụ Kiện",
      materials: "Nguyên Liệu",
      guns: "Vũ Khí (Súng)",
      screenshot: "Ảnh Chụp Màn Hình",
      liveLogs: "Nhật Ký Thời Gian Thực",
      farmingHistory: "Lịch Sử Tiến Trình",
      lastUpdate: "Cập Nhật Cuối",
      searchAccount: "Tìm kiếm tài khoản...",
      logout: "Đăng Xuất",
      username: "Tên Đăng Nhập",
      password: "Mật Khẩu",
      login: "Đăng Nhập",
      register: "Đăng Ký",
      backToDashboard: "Quay lại Bảng điều khiển",
      noAccounts: "Chưa có tài khoản nào được kết nối. Chạy script Lua và Python Gateway để bắt đầu gửi dữ liệu.",
      role: "Vai Trò",
      totalAccounts: "Tổng Số Acc",
      activeAccounts: "Đang Hoạt Động",
      totalBeli: "Tổng Beli",
      totalFragments: "Tổng Fragments",
      items: "Vật Phẩm",
      viewDetails: "Xem Chi Tiết",
      deleteAccount: "Xóa Dữ Liệu"
    }
  },
  en: {
    translation: {
      dashboardTitle: "ACCOUNT MANAGER DASHBOARD",
      accounts: "Accounts",
      online: "Online",
      offline: "Offline",
      level: "Level",
      beli: "Beli",
      fragments: "Fragments",
      sea: "Sea Map",
      fruit: "Devil Fruit",
      fightingStyle: "Fighting Style",
      sword: "Sword",
      onlineTime: "Online Time",
      farmingProgress: "Farming Progress",
      accessories: "Accessories",
      materials: "Materials",
      guns: "Guns",
      screenshot: "Live Screenshot",
      liveLogs: "Real-time Action Logs",
      farmingHistory: "Progress History",
      lastUpdate: "Last Update",
      searchAccount: "Search account...",
      logout: "Log Out",
      username: "Username",
      password: "Password",
      login: "Log In",
      register: "Register",
      backToDashboard: "Back to Dashboard",
      noAccounts: "No accounts connected yet. Run the Lua script and Python Gateway to start streaming.",
      role: "Role",
      totalAccounts: "Total Accounts",
      activeAccounts: "Active Accounts",
      totalBeli: "Total Beli",
      totalFragments: "Total Fragments",
      items: "Items",
      viewDetails: "View Details",
      deleteAccount: "Delete Data"
    }
  }
};

i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: "vi", // Default Vietnamese
    interpolation: {
      escapeValue: false
    }
  });

export default i18n;
