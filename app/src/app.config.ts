export default defineAppConfig({
  pages: [
    'pages/index/index',
    'pages/spot/index',
    'pages/walk/index',
    'pages/settings/index',
  ],
  window: {
    backgroundTextStyle: 'light',
    backgroundColor: '#f2ecdf',
    navigationBarBackgroundColor: '#f2ecdf',
    navigationBarTitleText: '风物志',
    navigationBarTextStyle: 'black',
  },
  permission: {
    'scope.userLocation': {
      desc: '用于找到你身边的景区，并在随行时确认到站',
    },
  },
  requiredPrivateInfos: ['getLocation'],
})
