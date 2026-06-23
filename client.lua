--[[
    Blox Fruits Account Monitor Client Script v3.0
    -----------------------------------------------
    Kiến trúc: Lua → Go Relay → Node.js API → MongoDB → React Dashboard
    
    HƯỚNG DẪN CẤU HÌNH:
    
    1. Nếu Go Relay chạy trên cùng máy (local dev):
       - Để nguyên GATEWAY_URL = "http://127.0.0.1:5050/data"
       
    2. Nếu Go Relay chạy trên PC và Roblox trong VMOS / VSPhone (cùng Wi-Fi LAN):
       - Thay "127.0.0.1" bằng IP LAN của PC. Ví dụ: "http://192.168.1.15:5050/data"
       - Tìm IP bằng `ipconfig` trên Windows.
       
    3. Nếu Go Relay đã deploy trên Render:
       - Thay GATEWAY_URL = "https://blox-fruits-go-relay.onrender.com/data"
       
    4. Nếu chạy Roblox trong Cloud Phone (UGPhone, Redfinger,...) và Go Relay trên PC:
       - Dùng Ngrok: `ngrok http 5050` → lấy URL dạng "https://xxxx.ngrok-free.app/data"
       
    Tương thích: Delta, Arceus X, Codex, Hydrogen, Fluxus,... trên Android và Môi trường ảo hóa.
    
    Hỗ trợ WebSocket fallback — nếu HTTP POST thất bại, script tự chuyển sang WebSocket.
]]

local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local LocalPlayer = Players.LocalPlayer

-- Configurable settings (modified in Settings tab)
local GATEWAY_URL = "http://127.0.0.1:5050/push" -- Go Relay URL
local GATEWAY_WS_URL = "ws://127.0.0.1:5050/ws" -- Go Relay WebSocket fallback
local UPDATE_INTERVAL = 30 -- Send data every 30 seconds
local MAX_RETRIES = 3 -- HTTP retry attempts
local USE_WEBSOCKET = false -- WebSockets fallback toggle

-- API Key State
local apiKey = nil
local keyExpiry = 0

-- Session & Uptime State
local startTime = os.time()
local sessionUptime = 0
local isPaused = false
local httpFailCount = 0
local lastPayloadString = ""
local heartbeatCounter = 0


-- UI Reference variables
local mainFrame
local toggleButton
local statusIndicator
local avatarImage
local labelLevel, labelBeliFrags, labelFruit, labelSeaRace, labelUptime
local gatewayInput, intervalInput, pauseBtn
local consoleScroll
local uiScale

-- Real-time UI Console Log function
local function logToConsole(message)
    local timestamp = os.date("%H:%M:%S")
    local text = string.format("[%s] %s", timestamp, message)
    print("[BF Monitor] " .. text)
    
    if consoleScroll then
        local logLabel = Instance.new("TextLabel")
        logLabel.Size = UDim2.new(1, -10, 0, 18)
        logLabel.BackgroundTransparency = 1
        logLabel.Font = Enum.Font.Code
        logLabel.TextSize = 11
        logLabel.TextColor3 = Color3.fromRGB(203, 213, 225) -- Slate 300
        logLabel.TextXAlignment = Enum.TextXAlignment.Left
        logLabel.Text = text
        logLabel.TextWrapped = true
        logLabel.Parent = consoleScroll
        
        -- Adjust Canvas Size automatically based on children contents
        local layout = consoleScroll:FindFirstChildOfClass("UIListLayout")
        if layout then
            consoleScroll.CanvasSize = UDim2.new(0, 0, 0, layout.AbsoluteContentSize.Y + 15)
            consoleScroll.CanvasPosition = Vector2.new(0, math.max(0, layout.AbsoluteContentSize.Y - consoleScroll.AbsoluteWindowSize.Y + 20))
        end
    end
end

-- Update Connection Status Dot
local function setStatus(state)
    if not statusIndicator then return end
    if state == "success" then
        statusIndicator.BackgroundColor3 = Color3.fromRGB(34, 197, 94) -- Green 500
    elseif state == "retry" then
        statusIndicator.BackgroundColor3 = Color3.fromRGB(234, 179, 8) -- Yellow 500
    elseif state == "error" then
        statusIndicator.BackgroundColor3 = Color3.fromRGB(239, 68, 68) -- Red 500
    else
        statusIndicator.BackgroundColor3 = Color3.fromRGB(148, 163, 184) -- Slate 400
    end
end

-- Helper function to safely retrieve values from player stats folder
local function getStatValue(path, default)
    local success, val = pcall(function()
        local current = LocalPlayer
        for _, name in ipairs(path) do
            current = current:WaitForChild(name, 2)
            if not current then return nil end
        end
        return current.Value
    end)
    return success and val or default
end

-- Determine active sea number using PlaceID
local function getSea()
    local placeId = game.PlaceId
    if placeId == 2753915549 then
        return 1
    elseif placeId == 4442272186 or placeId == 4442272183 then
        return 2
    elseif placeId == 7449423635 then
        return 3
    else
        return 1
    end
end

-- Retrieve equipped Devil Fruit and Mastery level
local function getEquippedFruit()
    local fruitName = "None"
    local fruitMastery = 0
    
    local character = LocalPlayer.Character
    local backpack = LocalPlayer.Backpack
    
    local function checkFruit(tool)
        if tool:IsA("Tool") and (tool.Name:find("Fruit") or tool:FindFirstChild("FruitName")) then
            fruitName = tool.Name
            local mastery = tool:FindFirstChild("Mastery") or tool:FindFirstChild("Level")
            if mastery then fruitMastery = mastery.Value end
        end
    end

    if character then
        for _, child in ipairs(character:GetChildren()) do
            checkFruit(child)
        end
    end
    if backpack then
        for _, child in ipairs(backpack:GetChildren()) do
            checkFruit(child)
        end
    end

    if fruitName == "None" then
        local folderFruit = getStatValue({"Data", "DevilFruit"}, "None")
        if folderFruit ~= "None" then
            fruitName = folderFruit
            fruitMastery = getStatValue({"Data", "DevilFruitMastery"}, 0)
        end
    end

    return fruitName, fruitMastery
end

-- Get inventory details (Swords, Fighting Styles, Accessories, Materials, Guns)
local function getInventory()
    local swords = {}
    local fightingStyles = {}
    local accessories = {}
    local materials = {}
    local guns = {}
    
    local function addUnique(tbl, name)
        if not table.find(tbl, name) then
            table.insert(tbl, name)
        end
    end

    -- 1. Try game CommF_ remote function getInventory
    local success, remoteData = pcall(function()
        local ReplicatedStorage = game:GetService("ReplicatedStorage")
        local commF = ReplicatedStorage:FindFirstChild("CommF_", true)
        if commF and commF:IsA("RemoteFunction") then
            return commF:InvokeServer("getInventory")
        end
        return nil
    end)

    if success and type(remoteData) == "table" then
        for _, item in ipairs(remoteData) do
            if type(item) == "table" and item.Name then
                local name = item.Name
                local rawType = item.Type or item.ToolTip or ""
                if rawType == "Sword" then
                    addUnique(swords, name)
                elseif rawType == "Melee" then
                    addUnique(fightingStyles, name)
                elseif rawType == "Gun" then
                    addUnique(guns, name)
                elseif rawType == "Wear" or rawType == "Accessory" then
                    addUnique(accessories, name)
                elseif rawType == "Material" then
                    local qty = item.Count or item.Quantity or item.amount or item.Value or 1
                    local found = false
                    for _, mat in ipairs(materials) do
                        if mat.name == name then
                            mat.amount = math.max(mat.amount, qty)
                            found = true
                            break
                        end
                    end
                    if not found then
                        table.insert(materials, { name = name, amount = qty })
                    end
                end
            end
        end
    end

    -- 2. Fallback / supplementary scanning from Character & Backpack (especially for current equipped fighting styles / weapons)
    local function scanContainer(container)
        for _, item in ipairs(container:GetChildren()) do
            if item:IsA("Tool") then
                local itemType = item:FindFirstChild("ToolTip") and item.ToolTip.Value or ""
                if itemType == "Sword" or item.Name == "CDK" or item.Name == "Hallow Scythe" or item.Name == "Shark Anchor" or item.Name == "Yama" or item.Name == "Tushita" or item.Name == "Dark Blade" or item.Name == "Saber" then
                    addUnique(swords, item.Name)
                elseif itemType == "Melee" or item.Name == "Godhuman" or item.Name == "Electric Claw" or item.Name == "Superhuman" or item.Name == "Dragon Talon" or item.Name == "Death Step" or item.Name == "Sharkman Karate" then
                    addUnique(fightingStyles, item.Name)
                elseif itemType == "Gun" or item.Name == "Soul Guitar" or item.Name == "Acidum Rifle" or item.Name == "Kabucha" then
                    addUnique(guns, item.Name)
                end
            end
        end
    end

    if LocalPlayer.Character then scanContainer(LocalPlayer.Character) end
    if LocalPlayer.Backpack then scanContainer(LocalPlayer.Backpack) end

    -- 3. Supplementary scanning from local Player Data folder if inventory is still empty/light
    local inventoryFolder = LocalPlayer:FindFirstChild("Data") and LocalPlayer.Data:FindFirstChild("Inventory")
    if inventoryFolder then
        for _, item in ipairs(inventoryFolder:GetChildren()) do
            local itemType = item:FindFirstChild("Type") and item.Type.Value or ""
            if itemType == "Sword" then
                addUnique(swords, item.Name)
            elseif itemType == "Gun" then
                addUnique(guns, item.Name)
            elseif itemType == "Accessory" then
                addUnique(accessories, item.Name)
            elseif itemType == "Material" then
                local qty = item:FindFirstChild("Quantity") and item.Quantity.Value or 1
                local found = false
                for _, mat in ipairs(materials) do
                    if mat.name == item.Name then
                        mat.amount = math.max(mat.amount, qty)
                        found = true
                        break
                    end
                end
                if not found then
                    table.insert(materials, { name = item.Name, amount = qty })
                end
            end
        end
    end

    return swords, fightingStyles, accessories, materials, guns
end

-- Drag behavior script for PC Mouse & Mobile Touch
local UserInputService = game:GetService("UserInputService")
local function makeDraggable(frame, dragAnchor)
    dragAnchor = dragAnchor or frame
    local dragging = false
    local dragInput
    local dragStart
    local startPos

    local function getScale(element)
        local current = element
        while current do
            local success, scaleObj = pcall(function()
                return current:FindFirstChildOfClass("UIScale")
            end)
            if success and scaleObj then
                return scaleObj.Scale
            end
            local parentSuccess, parent = pcall(function() return current.Parent end)
            current = parentSuccess and parent or nil
        end
        return 1
    end

    local function update(input)
        local delta = input.Position - dragStart
        local scale = getScale(frame)
        frame.Position = UDim2.new(
            startPos.X.Scale, 
            startPos.X.Offset + (delta.X / scale), 
            startPos.Y.Scale, 
            startPos.Y.Offset + (delta.Y / scale)
        )
    end

    dragAnchor.InputBegan:Connect(function(input)
        if input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.Touch then
            dragging = true
            dragStart = input.Position
            startPos = frame.Position

            input.Changed:Connect(function()
                if input.UserInputState == Enum.UserInputState.End then
                    dragging = false
                end
            end)
        end
    end)

    dragAnchor.InputChanged:Connect(function(input)
        if input.UserInputType == Enum.UserInputType.MouseMovement or input.UserInputType == Enum.UserInputType.Touch then
            dragInput = input
        end
    end)

    UserInputService.InputChanged:Connect(function(input)
        if input == dragInput and dragging then
            update(input)
        end
    end)
end

-- Update metrics display on the Dashboard UI tab
local function updateDashboardUI(level, beli, fragments, race, fruit, mastery)
    if not labelLevel then return end
    
    labelLevel.Text = "Cấp độ: " .. tostring(level) .. " / 2550"
    
    local function formatNum(val)
        local formatted = tostring(val)
        while true do  
            local k
            formatted, k = string.gsub(formatted, "^(-?%d+)(%d%d%d)", '%1,%2')
            if k == 0 then break end
        end
        return formatted
    end
    
    labelBeliFrags.Text = "Beli: $" .. formatNum(beli) .. " | Mảnh: " .. formatNum(fragments)
    labelFruit.Text = "Trái ÁQ: " .. fruit .. " (" .. tostring(mastery) .. ")"
    labelSeaRace.Text = "Biển " .. tostring(getSea()) .. " | " .. tostring(race)
end

-- GUI Builder Function
local function createGUI()
    local parentGui
    local success, coreGui = pcall(function() return game:GetService("CoreGui") end)
    if success and coreGui then
        parentGui = coreGui
    else
        parentGui = LocalPlayer:WaitForChild("PlayerGui")
    end

    -- Cleanup any existing duplicate GUI instances
    if parentGui:FindFirstChild("BF_AccountMonitor") then
        parentGui.BF_AccountMonitor:Destroy()
    end

    -- ScreenGui Container
    local screenGui = Instance.new("ScreenGui")
    screenGui.Name = "BF_AccountMonitor"
    screenGui.ResetOnSpawn = false
    screenGui.Parent = parentGui

    local function addCorner(parent, radius)
        local corner = Instance.new("UICorner")
        corner.CornerRadius = UDim.new(0, radius)
        corner.Parent = parent
        return corner
    end

    local function addStroke(parent, color, thickness)
        local stroke = Instance.new("UIStroke")
        stroke.Color = color
        stroke.Thickness = thickness or 1
        stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
        stroke.Parent = parent
        return stroke
    end

    -- 1. Floating Toggle Button
    toggleButton = Instance.new("TextButton")
    toggleButton.Name = "ToggleButton"
    toggleButton.Size = UDim2.new(0, 50, 0, 50)
    toggleButton.Position = UDim2.new(0, 15, 0, 150)
    toggleButton.BackgroundColor3 = Color3.fromRGB(30, 41, 59) -- Dark Slate
    toggleButton.Text = "📊"
    toggleButton.TextSize = 22
    toggleButton.TextColor3 = Color3.fromRGB(241, 245, 249)
    toggleButton.Font = Enum.Font.SourceSansBold
    toggleButton.Parent = screenGui
    addCorner(toggleButton, 25)
    addStroke(toggleButton, Color3.fromRGB(0, 170, 255), 1.5)
    makeDraggable(toggleButton)

    -- 2. Main Dashboard Window Frame
    mainFrame = Instance.new("Frame")
    mainFrame.Name = "MainFrame"
    mainFrame.AnchorPoint = Vector2.new(0.5, 0.5)
    mainFrame.Size = UDim2.new(0, 360, 0, 260)
    mainFrame.Position = UDim2.new(0.5, 0, 0.5, 0)
    mainFrame.BackgroundColor3 = Color3.fromRGB(15, 23, 42) -- Slate 900
    mainFrame.Visible = false
    mainFrame.Parent = screenGui
    addCorner(mainFrame, 12)
    addStroke(mainFrame, Color3.fromRGB(51, 65, 85), 1.5) -- Slate 700

    -- Dynamic UI Scaling for perfect portrait/vertical aspect ratio fit (VMOS, VSPhone, mobile, etc.)
    uiScale = Instance.new("UIScale")
    uiScale.Parent = mainFrame

    local function updateUIScale()
        local camera = workspace.CurrentCamera or game:GetService("Workspace").CurrentCamera
        if not camera then return end
        local viewportSize = camera.ViewportSize
        local screenWidth = viewportSize.X
        local screenHeight = viewportSize.Y
        
        -- Base design is 360 x 260.
        -- Fit within 90% of screen width and 60% of screen height.
        local scaleX = (screenWidth * 0.9) / 360
        local scaleY = (screenHeight * 0.6) / 260
        
        local finalScale = math.min(scaleX, scaleY)
        -- Clamp scale to keep UI usable on extremely high/low resolutions
        finalScale = math.clamp(finalScale, 0.6, 1.8)
        
        uiScale.Scale = finalScale
    end

    -- Initial scale calculations
    pcall(updateUIScale)

    -- Connect viewport change event for real-time responsiveness
    local camera = workspace.CurrentCamera or game:GetService("Workspace").CurrentCamera
    if camera then
        camera:GetPropertyChangedSignal("ViewportSize"):Connect(function()
            pcall(updateUIScale)
        end)
    end

    -- Header / Drag Bar
    local titleFrame = Instance.new("Frame")
    titleFrame.Name = "TitleFrame"
    titleFrame.Size = UDim2.new(1, 0, 0, 35)
    titleFrame.BackgroundTransparency = 1
    titleFrame.Parent = mainFrame
    makeDraggable(mainFrame, titleFrame)

    local titleText = Instance.new("TextLabel")
    titleText.Size = UDim2.new(1, -65, 1, 0)
    titleText.Position = UDim2.new(0, 12, 0, 0)
    titleText.BackgroundTransparency = 1
    titleText.Text = "Quản Lý Acc BF v3.0"
    titleText.TextSize = 13
    titleText.TextColor3 = Color3.fromRGB(241, 245, 249)
    titleText.Font = Enum.Font.GothamBold
    titleText.TextXAlignment = Enum.TextXAlignment.Left
    titleText.Parent = titleFrame

    -- Online Connection Status Dot
    statusIndicator = Instance.new("Frame")
    statusIndicator.Size = UDim2.new(0, 10, 0, 10)
    statusIndicator.Position = UDim2.new(1, -55, 0.5, -5)
    statusIndicator.BackgroundColor3 = Color3.fromRGB(148, 163, 184)
    statusIndicator.Parent = titleFrame
    addCorner(statusIndicator, 5)

    -- Minimize Button
    local closeBtn = Instance.new("TextButton")
    closeBtn.Size = UDim2.new(0, 24, 0, 24)
    closeBtn.Position = UDim2.new(1, -34, 0.5, -12)
    closeBtn.BackgroundColor3 = Color3.fromRGB(30, 41, 59)
    closeBtn.Text = "×"
    closeBtn.TextSize = 20
    closeBtn.TextColor3 = Color3.fromRGB(244, 63, 94)
    closeBtn.Font = Enum.Font.GothamBold
    closeBtn.Parent = titleFrame
    addCorner(closeBtn, 12)
    addStroke(closeBtn, Color3.fromRGB(244, 63, 94), 1)

    -- Show / Hide logic
    local function toggleMain()
        mainFrame.Visible = not mainFrame.Visible
        if mainFrame.Visible then
            toggleButton.BackgroundColor3 = Color3.fromRGB(15, 23, 42)
        else
            toggleButton.BackgroundColor3 = Color3.fromRGB(30, 41, 59)
        end
    end
    toggleButton.MouseButton1Click:Connect(toggleMain)
    closeBtn.MouseButton1Click:Connect(toggleMain)

    -- Navigation Bar Buttons Frame
    local navFrame = Instance.new("Frame")
    navFrame.Name = "NavFrame"
    navFrame.Size = UDim2.new(1, -20, 0, 28)
    navFrame.Position = UDim2.new(0, 10, 0, 40)
    navFrame.BackgroundTransparency = 1
    navFrame.Parent = mainFrame

    local tabs = {}
    local tabButtons = {}
    local tabConfig = {
        { name = "Tổng quan", key = "Dashboard", icon = "📊" },
        { name = "Cài đặt", key = "Settings", icon = "⚙️" },
        { name = "Nhật ký", key = "Console", icon = "💻" }
    }

    local function selectTab(tabName)
        for name, frame in pairs(tabs) do
            frame.Visible = (name == tabName)
        end
        for name, btn in pairs(tabButtons) do
            if name == tabName then
                btn.BackgroundColor3 = Color3.fromRGB(30, 41, 59)
                btn.TextColor3 = Color3.fromRGB(0, 170, 255)
                local str = btn:FindFirstChildOfClass("UIStroke")
                if not str then
                    addStroke(btn, Color3.fromRGB(0, 170, 255), 1)
                end
            else
                btn.BackgroundColor3 = Color3.fromRGB(15, 23, 42)
                btn.TextColor3 = Color3.fromRGB(148, 163, 184)
                local str = btn:FindFirstChildOfClass("UIStroke")
                if str then str:Destroy() end
            end
        end
    end

    for i, cfg in ipairs(tabConfig) do
        local tabKey = cfg.key or cfg.name
        local btn = Instance.new("TextButton")
        btn.Name = tabKey .. "Btn"
        btn.Size = UDim2.new(0.32, 0, 1, 0)
        btn.Position = UDim2.new((i - 1) * 0.34, 0, 0, 0)
        btn.BackgroundColor3 = Color3.fromRGB(15, 23, 42)
        btn.Text = cfg.icon .. " " .. cfg.name
        btn.TextSize = 12
        btn.TextColor3 = Color3.fromRGB(148, 163, 184)
        btn.Font = Enum.Font.GothamBold
        btn.Parent = navFrame
        addCorner(btn, 6)

        tabButtons[tabKey] = btn
        btn.MouseButton1Click:Connect(function()
            selectTab(tabKey)
        end)
    end

    -- Content Area Frame
    local contentFrame = Instance.new("Frame")
    contentFrame.Name = "ContentFrame"
    contentFrame.Size = UDim2.new(1, -20, 1, -85)
    contentFrame.Position = UDim2.new(0, 10, 0, 75)
    contentFrame.BackgroundTransparency = 1
    contentFrame.Parent = mainFrame

    -- A. Dashboard Tab Frame
    local dashFrame = Instance.new("Frame")
    dashFrame.Name = "DashboardTab"
    dashFrame.Size = UDim2.new(1, 0, 1, 0)
    dashFrame.BackgroundColor3 = Color3.fromRGB(30, 41, 59)
    dashFrame.BackgroundTransparency = 0.5
    dashFrame.Parent = contentFrame
    addCorner(dashFrame, 8)
    tabs["Dashboard"] = dashFrame

    -- Player headshot avatar
    avatarImage = Instance.new("ImageLabel")
    avatarImage.Size = UDim2.new(0, 64, 0, 64)
    avatarImage.Position = UDim2.new(0, 10, 0.5, -32)
    avatarImage.BackgroundColor3 = Color3.fromRGB(15, 23, 42)
    avatarImage.Parent = dashFrame
    addCorner(avatarImage, 32)
    addStroke(avatarImage, Color3.fromRGB(0, 170, 255), 1.5)

    task.spawn(function()
        pcall(function()
            local content, isReady = Players:GetUserThumbnailAsync(
                LocalPlayer.UserId,
                Enum.ThumbnailType.HeadShot,
                Enum.ThumbnailSize.Size100x100
            )
            if isReady then
                avatarImage.Image = content
            end
        end)
    end)

    -- Statistics Labels Frame
    local statsContainer = Instance.new("Frame")
    statsContainer.Size = UDim2.new(1, -90, 1, -16)
    statsContainer.Position = UDim2.new(0, 84, 0, 8)
    statsContainer.BackgroundTransparency = 1
    statsContainer.Parent = dashFrame

    local listLayout = Instance.new("UIListLayout")
    listLayout.Padding = UDim.new(0, 4)
    listLayout.Parent = statsContainer

    local function createStatLabel(name)
        local lbl = Instance.new("TextLabel")
        lbl.Size = UDim2.new(1, 0, 0, 20)
        lbl.BackgroundTransparency = 1
        lbl.Text = name .. ": Đang tải..."
        lbl.TextSize = 11
        lbl.TextColor3 = Color3.fromRGB(241, 245, 249)
        lbl.Font = Enum.Font.GothamMedium
        lbl.TextXAlignment = Enum.TextXAlignment.Left
        lbl.Parent = statsContainer
        return lbl
    end

    labelLevel = createStatLabel("Cấp độ")
    labelBeliFrags = createStatLabel("Beli / Mảnh")
    labelFruit = createStatLabel("Trái ÁQ")
    labelSeaRace = createStatLabel("Biển / Chủng tộc")
    labelUptime = createStatLabel("Thời gian treo")

    -- B. Settings Tab Frame
    local setFrame = Instance.new("Frame")
    setFrame.Name = "SettingsTab"
    setFrame.Size = UDim2.new(1, 0, 1, 0)
    setFrame.BackgroundColor3 = Color3.fromRGB(30, 41, 59)
    setFrame.BackgroundTransparency = 0.5
    setFrame.Visible = false
    setFrame.Parent = contentFrame
    addCorner(setFrame, 8)
    tabs["Settings"] = setFrame

    local setList = Instance.new("UIListLayout")
    setList.Padding = UDim.new(0, 4)
    setList.HorizontalAlignment = Enum.HorizontalAlignment.Center
    setList.Parent = setFrame

    local pad = Instance.new("Frame")
    pad.Size = UDim2.new(1, 0, 0, 2)
    pad.BackgroundTransparency = 1
    pad.Parent = setFrame

    -- Gateway input
    local gwLabel = Instance.new("TextLabel")
    gwLabel.Size = UDim2.new(0.9, 0, 0, 14)
    gwLabel.BackgroundTransparency = 1
    gwLabel.Text = "Địa chỉ Go Relay:"
    gwLabel.TextSize = 9
    gwLabel.TextColor3 = Color3.fromRGB(148, 163, 184)
    gwLabel.Font = Enum.Font.GothamBold
    gwLabel.TextXAlignment = Enum.TextXAlignment.Left
    gwLabel.Parent = setFrame

    gatewayInput = Instance.new("TextBox")
    gatewayInput.Size = UDim2.new(0.9, 0, 0, 22)
    gatewayInput.BackgroundColor3 = Color3.fromRGB(15, 23, 42)
    gatewayInput.Text = GATEWAY_URL
    gatewayInput.TextSize = 10
    gatewayInput.TextColor3 = Color3.fromRGB(241, 245, 249)
    gatewayInput.Font = Enum.Font.Code
    gatewayInput.TextTruncate = Enum.TextTruncate.AtEnd
    gatewayInput.ClearTextOnFocus = false
    gatewayInput.Parent = setFrame
    addCorner(gatewayInput, 4)
    addStroke(gatewayInput, Color3.fromRGB(71, 85, 105), 1)

    -- Interval input
    local intLabel = Instance.new("TextLabel")
    intLabel.Size = UDim2.new(0.9, 0, 0, 14)
    intLabel.BackgroundTransparency = 1
    intLabel.Text = "Chu kỳ đồng bộ (giây):"
    intLabel.TextSize = 9
    intLabel.TextColor3 = Color3.fromRGB(148, 163, 184)
    intLabel.Font = Enum.Font.GothamBold
    intLabel.TextXAlignment = Enum.TextXAlignment.Left
    intLabel.Parent = setFrame

    intervalInput = Instance.new("TextBox")
    intervalInput.Size = UDim2.new(0.9, 0, 0, 22)
    intervalInput.BackgroundColor3 = Color3.fromRGB(15, 23, 42)
    intervalInput.Text = tostring(UPDATE_INTERVAL)
    intervalInput.TextSize = 10
    intervalInput.TextColor3 = Color3.fromRGB(241, 245, 249)
    intervalInput.Font = Enum.Font.Code
    intervalInput.ClearTextOnFocus = false
    intervalInput.Parent = setFrame
    addCorner(intervalInput, 4)
    addStroke(intervalInput, Color3.fromRGB(71, 85, 105), 1)

    -- Setting Button row
    local ctrlFrame = Instance.new("Frame")
    ctrlFrame.Size = UDim2.new(0.9, 0, 0, 30)
    ctrlFrame.BackgroundTransparency = 1
    ctrlFrame.Parent = setFrame

    local function createBtn(text, pos, size, color)
        local btn = Instance.new("TextButton")
        btn.Size = size
        btn.Position = pos
        btn.BackgroundColor3 = color
        btn.Text = text
        btn.TextSize = 10
        btn.TextColor3 = Color3.fromRGB(241, 245, 249)
        btn.Font = Enum.Font.GothamBold
        btn.Parent = ctrlFrame
        addCorner(btn, 4)
        return btn
    end

    local saveBtn = createBtn("Lưu", UDim2.new(0, 0, 0, 4), UDim2.new(0.28, 0, 0, 22), Color3.fromRGB(34, 197, 94))
    local syncBtn = createBtn("Đồng bộ", UDim2.new(0.34, 0, 0, 4), UDim2.new(0.32, 0, 0, 22), Color3.fromRGB(59, 130, 246))
    pauseBtn = createBtn("Tạm dừng", UDim2.new(0.72, 0, 0, 4), UDim2.new(0.28, 0, 0, 22), Color3.fromRGB(239, 68, 68))

    saveBtn.MouseButton1Click:Connect(function()
        local newUrl = gatewayInput.Text
        local newInterval = tonumber(intervalInput.Text)
        if newUrl and newUrl ~= "" then
            GATEWAY_URL = newUrl
            if newUrl:find("http://") then
                GATEWAY_WS_URL = newUrl:gsub("http://", "ws://"):gsub("/data", "/ws")
            elseif newUrl:find("https://") then
                GATEWAY_WS_URL = newUrl:gsub("https://", "wss://"):gsub("/data", "/ws")
            end
            logToConsole("Đã lưu URL: " .. GATEWAY_URL)
        end
        if newInterval and newInterval > 0 then
            UPDATE_INTERVAL = newInterval
            logToConsole("Đã đặt chu kỳ: " .. tostring(UPDATE_INTERVAL) .. "s")
        end
    end)

    syncBtn.MouseButton1Click:Connect(function()
        logToConsole("Đang đồng bộ thủ công...")
        task.spawn(function()
            pcall(streamAccountStats)
        end)
    end)

    pauseBtn.MouseButton1Click:Connect(function()
        isPaused = not isPaused
        if isPaused then
            pauseBtn.Text = "Tiếp tục"
            pauseBtn.BackgroundColor3 = Color3.fromRGB(34, 197, 94)
            logToConsole("Đã TẠM DỪNG đồng bộ.")
            setStatus("idle")
        else
            pauseBtn.Text = "Tạm dừng"
            pauseBtn.BackgroundColor3 = Color3.fromRGB(239, 68, 68)
            logToConsole("Đã TIẾP TỤC đồng bộ.")
            setStatus("success")
        end
    end)

    -- C. Console Tab Frame
    local conFrame = Instance.new("Frame")
    conFrame.Name = "ConsoleTab"
    conFrame.Size = UDim2.new(1, 0, 1, 0)
    conFrame.BackgroundColor3 = Color3.fromRGB(15, 23, 42)
    conFrame.Visible = false
    conFrame.Parent = contentFrame
    addCorner(conFrame, 8)
    addStroke(conFrame, Color3.fromRGB(51, 65, 85), 1)
    tabs["Console"] = conFrame

    consoleScroll = Instance.new("ScrollingFrame")
    consoleScroll.Size = UDim2.new(1, -12, 1, -12)
    consoleScroll.Position = UDim2.new(0, 6, 0, 6)
    consoleScroll.BackgroundTransparency = 1
    consoleScroll.CanvasSize = UDim2.new(0, 0, 0, 0)
    consoleScroll.ScrollBarThickness = 4
    consoleScroll.ScrollBarImageColor3 = Color3.fromRGB(100, 116, 139)
    consoleScroll.Parent = conFrame

    local scrollList = Instance.new("UIListLayout")
    scrollList.Padding = UDim.new(0, 2)
    scrollList.Parent = consoleScroll

    selectTab("Dashboard")
end

-- Resolve HTTP compatibility
local function getRequestFunc()
    if request then return request end
    if http_request then return http_request end
    
    local success_genv, genv = pcall(getgenv)
    if success_genv and genv then
        if genv.request then return genv.request end
        if genv.http_request then return genv.http_request end
        if genv.http and genv.http.request then return genv.http.request end
    end
    
    if syn and syn.request then return syn.request end
    if http and http.request then return http.request end
    if fluxus and fluxus.request then return fluxus.request end
    return nil
end

-- Resolve WebSocket compatibility
local function getWebSocketFunc()
    if WebSocket then return WebSocket end
    
    local success_genv, genv = pcall(getgenv)
    if success_genv and genv then
        if genv.WebSocket then return genv.WebSocket end
    end
    
    if syn and syn.websocket then return syn.websocket end
    return nil
end

-- Fetch temporary API key from Go Gateway
local function fetchAPIKey()
    local keyUrl = GATEWAY_URL:gsub("/data", "/api/key"):gsub("/push", "/api/key"):gsub("/forward", "/api/key")
    logToConsole("Đang lấy API Key mới...")
    
    -- Try game:HttpGet first (very standard in Roblox executors for GET requests)
    local success, keyResponse = pcall(function()
        return game:HttpGet(keyUrl)
    end)
    
    if success and keyResponse then
        local decodeSuccess, data = pcall(function()
            return HttpService:JSONDecode(keyResponse)
        end)
        if decodeSuccess and data and data.api_key then
            apiKey = data.api_key
            keyExpiry = os.time() + 5400 -- Valid for 1.5 hours (server expires in 2h)
            logToConsole("Lấy API Key thành công! (HttpGet)")
            return true
        end
    end
    
    -- Fallback to request function
    local reqFunc = getRequestFunc()
    if reqFunc then
        local successReq, response = pcall(function()
            return reqFunc({
                Url = keyUrl,
                Method = "GET"
            })
        end)
        
        if successReq and response then
            local statusCode = response.StatusCode or response.status or 0
            if statusCode == 200 then
                local decodeSuccess, data = pcall(function()
                    return HttpService:JSONDecode(response.Body)
                end)
                if decodeSuccess and data and data.api_key then
                    apiKey = data.api_key
                    keyExpiry = os.time() + 5400
                    logToConsole("Lấy API Key thành công! (Request)")
                    return true
                end
            end
        end
    end
    
    logToConsole("Lỗi: Không lấy được API Key mới")
    return false
end

-- Send status payload via HTTP POST
local function sendViaHTTP(jsonPayload)
    local reqFunc = getRequestFunc()
    if not reqFunc then
        warn("[BF Monitor] HTTP Request function not found!")
        logToConsole("Lỗi: Không tìm thấy hàm HTTP")
        setStatus("error")
        return false
    end

    local success, response = pcall(function()
        return reqFunc({
            Url = GATEWAY_URL,
            Method = "POST",
            Headers = {
                ["Content-Type"] = "application/json"
            },
            Body = jsonPayload
        })
    end)

    if success and response then
        local statusCode = response.StatusCode or response.status or 0
        if statusCode == 200 then
            httpFailCount = 0
            logToConsole("Đồng bộ OK (HTTP 200)")
            setStatus("success")
            return true
        else
            warn("[BF Monitor] HTTP response code: " .. tostring(statusCode))
            logToConsole("Đồng bộ lỗi (HTTP " .. tostring(statusCode) .. ")")
            setStatus("error")
            return false
        end
    else
        warn("[BF Monitor] HTTP POST failed: " .. tostring(response))
        logToConsole("Đồng bộ lỗi (Lỗi kết nối HTTP)")
        setStatus("error")
        return false
    end
end

-- Send status payload via WebSockets
local function sendViaWebSocket(jsonPayload)
    local wsFunc = getWebSocketFunc()
    if not wsFunc then
        warn("[BF Monitor] WebSocket is not supported by this executor!")
        logToConsole("Lỗi: WebSocket không được hỗ trợ")
        setStatus("error")
        return false
    end

    local success, result = pcall(function()
        local ws = wsFunc.connect(GATEWAY_WS_URL)
        if ws then
            ws:Send(jsonPayload)
            task.wait(0.5)
            ws:Close()
            return true
        end
        return false
    end)

    if success and result then
        logToConsole("Đồng bộ OK (WebSocket)")
        setStatus("success")
        return true
    else
        warn("[BF Monitor] WebSocket failed: " .. tostring(result))
        logToConsole("Đồng bộ lỗi (Lỗi kết nối WS)")
        setStatus("error")
        return false
    end
end

-- Primary function to stream data
local function streamAccountStats()
    if isPaused then return end

    -- Verify or fetch API Key before proceeding
    if not apiKey or os.time() >= keyExpiry then
        local gotKey = fetchAPIKey()
        if not gotKey and not apiKey then
            logToConsole("Lỗi: Không có API Key hợp lệ. Bỏ qua chu kỳ.")
            return
        end
    end

    local level = getStatValue({"Data", "Level"}, 1)
    local beli = getStatValue({"Data", "Beli"}, 0)
    local fragments = getStatValue({"Data", "Fragments"}, 0)
    local race = getStatValue({"Data", "Race"}, "Human")
    
    local fruit, mastery = getEquippedFruit()
    
    local swords, fightingStyles, accessories, materials, guns = getInventory()
    local playTime = os.time() - startTime
    local onlineTime = playTime
    local startTimeStr = os.date("!%Y-%m-%dT%H:%M:%SZ", startTime)

    -- Update the local dashboard UI labels
    pcall(function()
        updateDashboardUI(level, beli, fragments, race, fruit, mastery)
    end)

    local payload = {
        api_key = apiKey,
        username = LocalPlayer.Name,
        account = LocalPlayer.Name,
        displayName = LocalPlayer.DisplayName,
        level = level,
        beli = beli,
        fragments = fragments,
        fragment = fragments,
        race = race,
        sea = getSea(),
        fruit = fruit,
        mastery = mastery,
        swords = swords,
        fightingStyles = fightingStyles,
        guns = guns,
        accessories = accessories,
        materials = materials,
        playTime = playTime,
        onlineTime = onlineTime,
        startTime = startTimeStr
    }

    local jsonPayload = HttpService:JSONEncode(payload)

    -- Check if payload has changed or heartbeat threshold is reached (e.g. every 10 loops = 5 mins)
    heartbeatCounter = heartbeatCounter + 1
    if jsonPayload == lastPayloadString and heartbeatCounter < 10 then
        -- Skip sending to save resources and bandwidth, but local UI is already updated
        return
    end

    heartbeatCounter = 0
    lastPayloadString = jsonPayload

    if not USE_WEBSOCKET then
        local sent = false
        for attempt = 1, MAX_RETRIES do
            if isPaused then return end
            setStatus("retry")
            logToConsole("Đang gửi... HTTP lần " .. attempt .. "/" .. MAX_RETRIES)
            sent = sendViaHTTP(jsonPayload)
            if sent then
                break
            else
                task.wait(1)
            end
        end

        if not sent then
            httpFailCount = httpFailCount + 1
            if httpFailCount >= 3 then
                logToConsole("HTTP lỗi 3 lần liên tiếp. Chuyển sang WebSocket...")
                USE_WEBSOCKET = true
            end
        end
    end

    if USE_WEBSOCKET then
        if isPaused then return end
        logToConsole("Đang gửi... WebSocket")
        local sent = sendViaWebSocket(jsonPayload)
        if not sent then
            logToConsole("WebSocket cũng lỗi. Quay lại HTTP...")
            USE_WEBSOCKET = false
            httpFailCount = 0
        end
    end
end

-- Initialize dynamic GUI safely
pcall(createGUI)

-- Live session timer loop
task.spawn(function()
    while true do
        task.wait(1)
        if labelUptime and not isPaused then
            sessionUptime = os.time() - startTime
            local hrs = math.floor(sessionUptime / 3600)
            local mins = math.floor((sessionUptime % 3600) / 60)
            local secs = sessionUptime % 60
            labelUptime.Text = string.format("Thời gian treo: %02dh %02dm %02ds", hrs, mins, secs)
        end
    end
end)

-- Main polling loop
task.spawn(function()
    logToConsole("============================================")
    logToConsole("Quản Lý Acc Blox Fruits v3.0")
    logToConsole("Go Relay: " .. GATEWAY_URL)
    logToConsole("WebSocket: " .. GATEWAY_WS_URL)
    logToConsole("Chu kỳ: " .. UPDATE_INTERVAL .. "s")
    logToConsole("============================================")
    
    while true do
        if not isPaused then
            pcall(streamAccountStats)
        end
        task.wait(UPDATE_INTERVAL)
    end
end)
