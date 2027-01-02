import React from 'react';

interface DemoRoleSwitchButtonProps {
    variant?: 'navbar' | 'navbar-mobile' | 'drawer' | 'sidebar' | 'sidebar-collapsed';
    onAfterSwitch?: () => void;
}

export const DemoRoleSwitchButton: React.FC<DemoRoleSwitchButtonProps> = () => null;

export default DemoRoleSwitchButton;
