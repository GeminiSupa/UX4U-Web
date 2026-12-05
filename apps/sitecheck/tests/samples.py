"""API replies shaped like Hikvision ISAPI and Dahua CGI documentation examples.
Replace or extend with captures from real recorders as models get tested."""

NS = 'xmlns="http://www.hikvision.com/ver20/XMLSchema" version="2.0"'

HIK_DEVICE_INFO = f"""<?xml version="1.0" encoding="UTF-8"?>
<DeviceInfo {NS}>
  <deviceName>Shop NVR</deviceName>
  <deviceID>48443030-3637-3534-3837-e0baadf3b1b0</deviceID>
  <model>DS-7604NI-K1</model>
  <serialNumber>DS-7604NI-K10420190801CCRRD12345678WCVU</serialNumber>
  <firmwareVersion>V4.22.005</firmwareVersion>
  <firmwareReleasedDate>build 190802</firmwareReleasedDate>
  <deviceType>NVR</deviceType>
</DeviceInfo>"""

HIK_TIME = f"""<?xml version="1.0" encoding="UTF-8"?>
<Time {NS}><timeMode>NTP</timeMode><localTime>{{local}}</localTime><timeZone>CST-5:00:00</timeZone></Time>"""

HIK_STORAGE = f"""<?xml version="1.0" encoding="UTF-8"?>
<storage {NS}>
  <hddList>
    <hdd>
      <id>1</id><hddName>hdd1</hddName><hddPath></hddPath><hddType>SATA</hddType>
      <status>ok</status><capacity>1907729</capacity><freeSpace>0</freeSpace><property>RW</property>
    </hdd>
  </hddList>
</storage>"""

HIK_PROXY_CHANNELS = f"""<?xml version="1.0" encoding="UTF-8"?>
<InputProxyChannelList {NS}>
  <InputProxyChannel>
    <id>1</id><name>Front door</name>
    <sourceInputPortDescriptor><proxyProtocol>HIKVISION</proxyProtocol><addressingFormatType>ipaddress</addressingFormatType>
      <ipAddress>192.168.254.2</ipAddress><managePortNo>8000</managePortNo><srcInputPort>1</srcInputPort></sourceInputPortDescriptor>
  </InputProxyChannel>
  <InputProxyChannel>
    <id>2</id><name>Counter</name>
    <sourceInputPortDescriptor><ipAddress>192.168.254.3</ipAddress></sourceInputPortDescriptor>
  </InputProxyChannel>
</InputProxyChannelList>"""

HIK_PROXY_STATUS = f"""<?xml version="1.0" encoding="UTF-8"?>
<InputProxyChannelStatusList {NS}>
  <InputProxyChannelStatus><id>1</id><online>true</online></InputProxyChannelStatus>
  <InputProxyChannelStatus><id>2</id><online>false</online></InputProxyChannelStatus>
</InputProxyChannelStatusList>"""

HIK_STREAMING = f"""<?xml version="1.0" encoding="UTF-8"?>
<StreamingChannelList {NS}>
  <StreamingChannel>
    <id>101</id><channelName>Front door</channelName><enabled>true</enabled>
    <Video><videoCodecType>H.265</videoCodecType><videoResolutionWidth>2560</videoResolutionWidth>
      <videoResolutionHeight>1440</videoResolutionHeight><videoQualityControlType>VBR</videoQualityControlType>
      <vbrUpperCap>4096</vbrUpperCap><maxFrameRate>2500</maxFrameRate></Video>
  </StreamingChannel>
  <StreamingChannel>
    <id>102</id><channelName>Front door</channelName><enabled>true</enabled>
    <Video><videoCodecType>H.264</videoCodecType><videoResolutionWidth>640</videoResolutionWidth>
      <videoResolutionHeight>360</videoResolutionHeight><videoQualityControlType>VBR</videoQualityControlType>
      <vbrUpperCap>512</vbrUpperCap><maxFrameRate>1500</maxFrameRate></Video>
  </StreamingChannel>
  <StreamingChannel>
    <id>201</id><channelName>Counter</channelName><enabled>true</enabled>
    <Video><videoCodecType>H.264</videoCodecType><videoResolutionWidth>1920</videoResolutionWidth>
      <videoResolutionHeight>1080</videoResolutionHeight><videoQualityControlType>CBR</videoQualityControlType>
      <constantBitRate>2048</constantBitRate><maxFrameRate>2500</maxFrameRate></Video>
  </StreamingChannel>
</StreamingChannelList>"""

HIK_TRACKS = f"""<?xml version="1.0" encoding="UTF-8"?>
<TrackList {NS}>
  <Track>
    <id>101</id><Channel>1</Channel><Enable>true</Enable>
    <TrackSchedule><ScheduleBlock><ScheduleAction><id>1</id>
      <Actions><Record>true</Record><ActionRecordingMode>CMR</ActionRecordingMode></Actions>
    </ScheduleAction></ScheduleBlock></TrackSchedule>
  </Track>
  <Track>
    <id>201</id><Channel>2</Channel><Enable>false</Enable>
  </Track>
</TrackList>"""

DAHUA_PAGES = {
    "/cgi-bin/magicBox.cgi?action=getDeviceType": "type=DHI-NVR4104HS-4KS2\r\n",
    "/cgi-bin/magicBox.cgi?action=getSerialNo": "sn=6G0123PAZ12345\r\n",
    "/cgi-bin/magicBox.cgi?action=getSoftwareVersion": "version=4.001.0000000.4.R,build:2021-03-11\r\n",
    "/cgi-bin/magicBox.cgi?action=getMachineName": "name=Office NVR\r\n",
    "/cgi-bin/global.cgi?action=getCurrentTime": "result={local}\r\n",
    "/cgi-bin/storageDevice.cgi?action=getDeviceAllInfo": (
        "list.info[0].Detail[0].IsError=false\r\n"
        "list.info[0].Detail[0].Path=/dev/sda1\r\n"
        "list.info[0].Detail[0].TotalBytes=1000189966336.000000\r\n"
        "list.info[0].Detail[0].Type=ReadWrite\r\n"
        "list.info[0].Detail[0].UsedBytes=1000189966336.000000\r\n"
        "list.info[0].Name=/dev/sda\r\n"
        "list.info[0].State=Success\r\n"
    ),
    "/cgi-bin/configManager.cgi?action=getConfig&name=ChannelTitle": (
        "table.ChannelTitle[0].Name=Gate\r\ntable.ChannelTitle[1].Name=Parking\r\n"
    ),
    "/cgi-bin/configManager.cgi?action=getConfig&name=Encode": (
        "table.Encode[0].MainFormat[0].Video.BitRate=4096\r\n"
        "table.Encode[0].MainFormat[0].Video.Compression=H.265\r\n"
        "table.Encode[0].MainFormat[0].Video.FPS=25\r\n"
        "table.Encode[0].MainFormat[0].Video.Height=1080\r\n"
        "table.Encode[0].MainFormat[0].Video.Width=1920\r\n"
        "table.Encode[0].ExtraFormat[0].Video.BitRate=512\r\n"
        "table.Encode[0].ExtraFormat[0].Video.Width=704\r\n"
        "table.Encode[0].ExtraFormat[0].Video.Height=576\r\n"
        "table.Encode[1].MainFormat[0].Video.BitRate=2048\r\n"
        "table.Encode[1].MainFormat[0].Video.Compression=H.264\r\n"
        "table.Encode[1].MainFormat[0].Video.FPS=15\r\n"
        "table.Encode[1].MainFormat[0].Video.Height=720\r\n"
        "table.Encode[1].MainFormat[0].Video.Width=1280\r\n"
    ),
    "/cgi-bin/configManager.cgi?action=getConfig&name=RecordMode": (
        "table.RecordMode[0].Mode=0\r\ntable.RecordMode[1].Mode=2\r\n"
    ),
    "/cgi-bin/LogicDeviceManager.cgi?action=getCameraState&uniqueChannels[0]=-1": (
        "states[0].channel=0\r\nstates[0].connectionState=Connected\r\n"
        "states[1].channel=1\r\nstates[1].connectionState=Connected\r\n"
    ),
}
